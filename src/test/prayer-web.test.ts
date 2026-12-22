import { describe, expect, it } from "vitest";
import { normalizePrayerOptions, prayerRegionSearchScore } from "@/lib/prayer/web-options";

describe("website prayer selection", () => {
  it("keeps a chosen official place and period", () => {
    expect(normalizePrayerOptions("andijon-shahri", "week")).toEqual({ region: "andijon-shahri", period: "week" });
    expect(normalizePrayerOptions("samarqand-shahri", "month")).toEqual({ region: "samarqand-shahri", period: "month" });
  });
  it("opens Tashkent today for unknown or absent choices", () => {
    expect(normalizePrayerOptions("../../invalid", "invalid")).toEqual({ region: "toshkent-shahri", period: "today" });
    expect(normalizePrayerOptions()).toEqual({ region: "toshkent-shahri", period: "today" });
  });
  it("finds places regardless of case and Uzbek apostrophe spelling", () => {
    expect(prayerRegionSearchScore("Qo‘qon shahri qoqon-shahri", " QO'QON ")).toBe(1);
    expect(prayerRegionSearchScore("O‘rta Chirchiq tumani", "orta chirchiq")).toBe(1);
    expect(prayerRegionSearchScore("Andijon shahri andijon-shahri", "shahri andijon")).toBe(1);
  });
  it("does not show unrelated places and allows an empty search", () => {
    expect(prayerRegionSearchScore("Andijon shahri", "Samarqand")).toBe(0);
    expect(prayerRegionSearchScore("Andijon shahri", "   ")).toBe(1);
  });
});