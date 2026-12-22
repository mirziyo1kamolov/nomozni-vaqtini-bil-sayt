// Region and district lists for the inline location pickers (main location and reminders).
// Kept in memory for a few minutes: they change only through admin data updates.
import { supabaseAdmin } from "@/server/supabase.server";
import type { Lang } from "@/lib/bot/i18n";
import type { RegionRow } from "@/lib/bot/keyboards";
import { allLocations, nameIn } from "./bot-core.server";

const TTL_MS = 5 * 60_000;
let regionsCache: { at: number; rows: Promise<RegionRow[]> } | null = null;

export function listRegions(): Promise<RegionRow[]> {
  if (!regionsCache || Date.now() - regionsCache.at > TTL_MS) {
    const rows = (async () => {
      const { data, error } = await supabaseAdmin.from("regions").select("id, slug, name_uz, name_ru, name_en");
      if (error) throw new Error(`regions: ${error.message}`);
      return data ?? [];
    })();
    regionsCache = { at: Date.now(), rows };
    rows.catch(() => {
      regionsCache = null;
    });
  }
  return regionsCache.rows;
}

export async function getRegion(id: number): Promise<RegionRow | null> {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return (await listRegions()).find((r) => r.id === id) ?? null;
}

/** Districts/cities of a region that the bot can show weather for, sorted by their name in `lang`. */
export async function listDistricts(regionId: number, lang: Lang) {
  return (await allLocations())
    .filter((l) => l.region_id === regionId && l.is_available)
    .map((l) => ({ id: l.id, label: nameIn(l, lang) ?? l.name_uz }))
    .sort((a, b) => a.label.localeCompare(b.label, lang === "ru" ? "ru" : "uz"));
}
