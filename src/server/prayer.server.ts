import { parsePrayerApi, type PrayerData, type PrayerPeriod } from "@/lib/prayer/types";
import { prayerRegionCandidates, type PrayerLocation } from "@/lib/prayer/regions";
import { supabaseAdmin, type Json } from "./supabase.server";

const API_ROOT = "https://namoz-vaqti.uz/lotin/namoz-vaqtlari";
const PERIOD_PATH: Record<PrayerPeriod, string> = { today: "", week: "/haftalik", month: "/oylik" };
const CACHE_FRESH_MS: Record<PrayerPeriod, number> = { today: 5 * 60_000, week: 60 * 60_000, month: 60 * 60_000 };

export class PrayerSourceError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function prayerApiUrl(regionSlug: string, period: PrayerPeriod): string {
  if (!/^[a-z0-9-]+$/.test(regionSlug)) throw new Error("Noto‘g‘ri namoz hududi");
  return `${API_ROOT}/${regionSlug}${PERIOD_PATH[period]}?format=json`;
}

async function fetchPrayer(regionSlug: string, period: PrayerPeriod): Promise<PrayerData> {
  const response = await fetch(prayerApiUrl(regionSlug, period), {
    headers: { Accept: "application/json", "User-Agent": "NamozVaqtiPro/1.0 (Telegram prayer bot)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new PrayerSourceError(response.status, `Namoz manbasi: HTTP ${response.status}`);
  return parsePrayerApi(await response.json(), new Date().toISOString());
}

type CacheRow = { payload: Json; fetched_at: string };

async function readCache(regionSlug: string, period: PrayerPeriod): Promise<PrayerData | null> {
  try {
    const { data, error } = await supabaseAdmin
      .from("prayer_cache")
      .select("payload, fetched_at")
      .eq("region_slug", regionSlug)
      .eq("period", period)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as unknown as CacheRow;
    const parsed = parsePrayerApi(row.payload, row.fetched_at);
    return parsed;
  } catch {
    return null;
  }
}

async function writeCache(data: PrayerData, period: PrayerPeriod): Promise<void> {
  try {
    await supabaseAdmin.from("prayer_cache").upsert(
      {
        region_slug: data.regionSlug,
        period,
        prayer_date: data.date,
        payload: {
          meta: { region: { slug: data.regionSlug, name: data.regionName, parent: null }, date: data.date, now: data.now, urls: { canonical: data.sourceUrl } },
          today: { times: data.times, current: data.current, next: data.next },
          period_table: data.days.map((day) => ({ date: `${day.date.slice(8, 10)}.${day.date.slice(5, 7)}.${day.date.slice(0, 4)}`, times: day.times })),
        },
        fetched_at: data.fetchedAt,
      },
      { onConflict: "region_slug,period" },
    );
  } catch (error) {
    console.error("Namoz keshi saqlanmadi", error instanceof Error ? error.message : error);
  }
}

/** Fresh source first, a clearly marked saved schedule if the source is temporarily down. */
export async function getPrayerTimes(regionSlug: string, period: PrayerPeriod = "today"): Promise<PrayerData> {
  const cached = await readCache(regionSlug, period);
  if (cached && Date.now() - new Date(cached.fetchedAt).getTime() < CACHE_FRESH_MS[period]) return cached;
  try {
    const fresh = await fetchPrayer(regionSlug, period);
    await writeCache(fresh, period);
    return fresh;
  } catch (error) {
    if (cached) return { ...cached, stale: true };
    throw error;
  }
}

export async function getLocationPrayer(location: PrayerLocation, period: PrayerPeriod = "today"): Promise<PrayerData> {
  let lastError: unknown;
  for (const slug of prayerRegionCandidates(location)) {
    try {
      return await getPrayerTimes(slug, period);
    } catch (error) {
      lastError = error;
      if (!(error instanceof PrayerSourceError) || error.status !== 404) throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Namoz jadvali topilmadi");
}
