// Server-only weather service. Each place reads ob-havo.com when it has a page there, otherwise
// ob-havo-uz.com; districts no site publishes show their nearest covered place (labeled in the bot).
// Every caller goes through getLocationWeather, so a place is fetched at most once per cache window.
import { supabaseAdmin } from "@/server/supabase.server";
import { parseObHavoCom } from "@/lib/weather/obhavo-com";
import { parseObHavoPage } from "@/lib/weather/parser";
import type { WeatherResult, WeatherSnapshot } from "@/lib/weather/types";
import type { Json } from "@/server/supabase.server";

export const CACHE_TTL_MINUTES = 30;
const FETCH_TIMEOUT_MS = 12000;
const USER_AGENT = "Mozilla/5.0 (compatible; ObHavoYordamchisi/1.0; cached, low-frequency)";
const OBHAVO_API = "https://www.ob-havo.com/v1/weather-for-location/";

export type WeatherChannel = "web" | "telegram" | "notification" | "admin";

export const MESSAGES = {
  unavailable: "Bu hudud uchun hozircha ob-havo ma'lumoti mavjud emas.",
  sourceError:
    "Ob-havo manbasi bilan bog‘lanib bo‘lmadi. Oxirgi yangilanish vaqti ko‘rsatilgan eski ma'lumot mavjud bo‘lsa, u alohida belgilanadi.",
  notFound: "Hudud topilmadi.",
};

export const SOURCE_COLS =
  "id, name_uz, source_url, is_available, weather_location_id, obhavo_url, obhavo_place, obhavo_city, obhavo_token";
export type SourceLocation = {
  id: number;
  name_uz: string;
  source_url: string | null;
  is_available: boolean;
  weather_location_id: number | null;
  obhavo_url: string | null;
  obhavo_place: string | null;
  obhavo_city: string | null;
  obhavo_token: string | null;
};

class SourceError extends Error {
  constructor(
    public kind: "fetch_error" | "parse_error",
    message: string,
  ) {
    super(message);
  }
}

async function logSource(locationId: number | null, status: string, responseTime: number | null, error?: string) {
  await supabaseAdmin.from("weather_source_logs").insert({
    location_id: locationId,
    status,
    response_time: responseTime,
    error_message: error ? error.slice(0, 500) : null,
  });
}

async function timedFetch(url: string, init: RequestInit = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e) {
    throw new SourceError("fetch_error", e instanceof Error ? e.message : String(e));
  } finally {
    clearTimeout(timer);
  }
}

// ---------- ob-havo.com ----------
type ObHavoKey = { token: string; place: string; city: string };

/** The page publishes a per-place key its own scripts send with the data request. */
async function readObHavoKey(loc: SourceLocation): Promise<ObHavoKey> {
  const res = await timedFetch(loc.obhavo_url!, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" } });
  if (!res.ok) throw new SourceError("fetch_error", `Sahifa javobi: HTTP ${res.status}`);
  const html = await res.text();
  const token = html.match(/authorizationToken\s*=\s*"([a-f0-9]+)"/)?.[1];
  const place = html.match(/placeForRest\s*=\s*"([^"]+)"/)?.[1];
  const city = html.match(/globalCityNameForRest\s*=\s*"([^"]+)"/)?.[1];
  if (!token || !place || !city) throw new SourceError("parse_error", "Sahifada kalit topilmadi");
  await supabaseAdmin.from("locations").update({ obhavo_token: token, obhavo_place: place, obhavo_city: city }).eq("id", loc.id);
  return { token, place, city };
}

async function callObHavo(loc: SourceLocation, key: ObHavoKey): Promise<{ status: number; json: unknown }> {
  const res = await timedFetch(OBHAVO_API, {
    method: "POST",
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
      Referer: loc.obhavo_url!,
      Authority: key.token,
    },
    body: new URLSearchParams({ place: key.place, city: key.city, country: "Uzbekistan", language: "uzbek" }).toString(),
  });
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  const bodyStatus = (json as { status?: number } | null)?.status;
  return { status: res.status === 200 && typeof bodyStatus === "number" ? bodyStatus : res.status, json };
}

async function readObHavoCom(loc: SourceLocation, fetchedAt: string): Promise<WeatherSnapshot> {
  let key: ObHavoKey =
    loc.obhavo_token && loc.obhavo_place && loc.obhavo_city
      ? { token: loc.obhavo_token, place: loc.obhavo_place, city: loc.obhavo_city }
      : await readObHavoKey(loc);
  let r = await callObHavo(loc, key);
  if (r.status === 401 || r.status === 403) {
    key = await readObHavoKey(loc); // key changed on the site: read it again once
    r = await callObHavo(loc, key);
  }
  if (r.status !== 200) throw new SourceError("fetch_error", `ob-havo.com javobi: ${r.status}`);
  try {
    return parseObHavoCom(r.json, { location_id: loc.id, location_name: loc.name_uz, source_url: loc.obhavo_url!, fetched_at: fetchedAt });
  } catch (e) {
    throw new SourceError("parse_error", e instanceof Error ? e.message : String(e));
  }
}

// ---------- ob-havo-uz.com ----------
async function readObHavoUz(loc: SourceLocation, url: string, fetchedAt: string): Promise<WeatherSnapshot> {
  const get = () => timedFetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" } });
  let res = await get();
  if (res.status >= 500) res = await get(); // this site often fails once with a 5xx, then answers
  if (!res.ok) throw new SourceError("fetch_error", `Manba javobi: HTTP ${res.status}`);
  const html = await res.text();
  try {
    return parseObHavoPage(html, { location_id: loc.id, location_name: loc.name_uz, source_url: url, fetched_at: fetchedAt });
  } catch (e) {
    throw new SourceError("parse_error", e instanceof Error ? e.message : String(e));
  }
}

const isObHavoUz = (url: string | null): url is string => !!url && url.includes("ob-havo-uz.com");

// Share only unfinished refreshes within this server instance. The database remains
// the 30-minute cache; failures and successes both release their entry for retries.
const pendingRefreshes = new Map<number, Promise<WeatherSnapshot>>();

export function fetchAndStore(loc: SourceLocation): Promise<WeatherSnapshot> {
  const existing = pendingRefreshes.get(loc.id);
  if (existing) return existing;
  const pending = fetchAndStoreOnce(loc).finally(() => {
    pendingRefreshes.delete(loc.id);
  });
  pendingRefreshes.set(loc.id, pending);
  return pending;
}

/** Reads the place from its sources (ob-havo.com first, ob-havo-uz.com as backup) and caches it. */
async function fetchAndStoreOnce(loc: SourceLocation): Promise<WeatherSnapshot> {
  const started = Date.now();
  const fetchedAt = new Date().toISOString();
  let snapshot: WeatherSnapshot;
  try {
    if (loc.obhavo_url) {
      try {
        snapshot = await readObHavoCom(loc, fetchedAt);
      } catch (e) {
        if (!isObHavoUz(loc.source_url)) throw e;
        await logSource(loc.id, e instanceof SourceError ? e.kind : "fetch_error", Date.now() - started, `ob-havo.com: ${(e as Error).message}`);
        snapshot = await readObHavoUz(loc, loc.source_url, fetchedAt);
      }
    } else if (isObHavoUz(loc.source_url)) {
      snapshot = await readObHavoUz(loc, loc.source_url, fetchedAt);
    } else {
      throw new SourceError("fetch_error", "Hudud uchun manba yo'q");
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logSource(loc.id, e instanceof SourceError ? e.kind : "fetch_error", Date.now() - started, msg);
    throw new Error(msg);
  }

  const expiresAt = new Date(Date.now() + CACHE_TTL_MINUTES * 60_000).toISOString();
  const dailyRows = snapshot.daily
    .filter((d) => d.date)
    .map((d) => ({
      location_id: loc.id,
      forecast_date: d.date as string,
      forecast_payload: d as unknown as Json,
      source_url: snapshot.source_url,
      fetched_at: fetchedAt,
    }));
  await Promise.all([
    supabaseAdmin.from("current_weather").upsert(
      {
        location_id: loc.id,
        weather_payload: snapshot as unknown as Json,
        source_url: snapshot.source_url,
        fetched_at: fetchedAt,
        expires_at: expiresAt,
      },
      { onConflict: "location_id" },
    ),
    dailyRows.length ? supabaseAdmin.from("forecasts").upsert(dailyRows, { onConflict: "location_id,forecast_date" }) : null,
    supabaseAdmin.from("locations").update({ last_verified_at: fetchedAt }).eq("id", loc.id),
    logSource(loc.id, "success", Date.now() - started),
  ]);
  return snapshot;
}

export async function getLocationWeather(
  locationId: number,
  channel: WeatherChannel,
  opts: { force?: boolean } = {},
  depth = 0,
): Promise<WeatherResult> {
  // Place and cached weather in one round trip.
  const [{ data }, { data: cached }] = await Promise.all([
    supabaseAdmin.from("locations").select(SOURCE_COLS).eq("id", locationId).maybeSingle(),
    supabaseAdmin.from("current_weather").select("weather_payload, expires_at").eq("location_id", locationId).maybeSingle(),
  ]);
  const location = data as SourceLocation | null;
  if (!location) return { status: "not_found", weather: null, message: MESSAGES.notFound };
  if (!location.is_available) return { status: "unavailable", weather: null, message: MESSAGES.unavailable };

  // A district no site publishes: show its nearest covered place.
  if (location.weather_location_id && location.weather_location_id !== locationId && depth === 0) {
    return getLocationWeather(location.weather_location_id, channel, opts, 1);
  }

  const logged =
    channel !== "admin" ? supabaseAdmin.from("weather_requests").insert({ location_id: locationId, channel }).then(() => undefined) : null;

  let result: WeatherResult;
  if (cached && !opts.force && new Date(cached.expires_at).getTime() > Date.now()) {
    result = { status: "ok", weather: cached.weather_payload as unknown as WeatherSnapshot };
  } else {
    try {
      result = { status: "ok", weather: await fetchAndStore(location) };
    } catch {
      result = cached
        ? { status: "stale", weather: { ...(cached.weather_payload as unknown as WeatherSnapshot), is_stale: true } }
        : { status: "source_error", weather: null, message: MESSAGES.sourceError };
    }
  }
  await logged;
  return result;
}

/** Refreshes places people use shortly before their cache expires, so the bot answers from cache. */
export async function warmWeather(limit = 4) {
  const { data: ids, error } = await supabaseAdmin.rpc("weather_locations_to_warm", { _limit: limit });
  if (error) throw new Error(`warm list: ${error.message}`);
  const list = (ids ?? []).map((r: { location_id: number }) => Number(r.location_id));
  if (!list.length) return { refreshed: 0, failed: 0 };
  const { data: locs } = await supabaseAdmin.from("locations").select(SOURCE_COLS).in("id", list);
  const results = await Promise.allSettled(((locs ?? []) as SourceLocation[]).map((l) => fetchAndStore(l)));
  return { refreshed: results.filter((r) => r.status === "fulfilled").length, failed: results.filter((r) => r.status === "rejected").length };
}
