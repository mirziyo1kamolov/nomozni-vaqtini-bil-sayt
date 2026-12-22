import { WEB_PRAYER_REGIONS } from "./web-regions";
import type { PrayerPeriod } from "./types";

/** Search names and slugs with common Uzbek apostrophe spellings treated alike. */
export function prayerRegionSearchScore(value: string, search: string): number {
  const normalize = (text: string) => text.toLocaleLowerCase("uz-UZ").replace(/['‘’ʻʼ`]/g, "").replace(/-/g, " ").trim();
  const name = normalize(value);
  const words = normalize(search).split(/\s+/).filter(Boolean);
  return words.every((word) => name.includes(word)) ? 1 : 0;
}

export function normalizePrayerOptions(region?: string, period?: string): { region: string; period: PrayerPeriod } {
  return {
    region: WEB_PRAYER_REGIONS.some((item) => item.slug === region) ? region! : "toshkent-shahri",
    period: period === "week" || period === "month" ? period : "today",
  };
}