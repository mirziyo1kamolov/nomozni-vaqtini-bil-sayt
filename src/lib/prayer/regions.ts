// namoz-vaqti.uz uses a shorter slug for the Karakalpakstan regional schedule.
const REGION_ALIASES: Record<string, string> = {
  "qoraqalpogiston-respublikasi": "qoraqalpogiston",
  margilon: "marghilon-shahri",
  navoiy: "navoiy-shahri",
  "orta-chirchiq": "ortachirchiq",
  "quyi-chirchiq": "quyichirchiq",
  shirin: "shirin-shahri",
  toshkent: "toshkent-shahri",
  xonabod: "xonobod-shahri",
  yangiyer: "yangiyer-shahri",
};

export type PrayerLocation = { slug: string; location_type?: string; regions?: { slug: string } | null };

/** City schedule first, then district, with the region as a clearly labelled final fallback. */
export function prayerRegionCandidates(location: PrayerLocation): string[] {
  const local = REGION_ALIASES[location.slug] ?? location.slug;
  const city = location.location_type === "shahar" && !local.endsWith("-shahri") ? `${local}-shahri` : null;
  const parentSlug = location.regions?.slug;
  const parent = parentSlug ? (REGION_ALIASES[parentSlug] ?? parentSlug) : null;
  return [...new Set([local, city, parent].filter((slug): slug is string => Boolean(slug && /^[a-z0-9-]+$/.test(slug))))];
}
