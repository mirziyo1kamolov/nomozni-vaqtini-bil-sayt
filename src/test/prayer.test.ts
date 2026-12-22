import { describe, expect, it } from "vitest";
import { prayerRegionCandidates } from "@/lib/prayer/regions";
import { parsePrayerApi, prayerReminderDue, reminderMatchesChosenPlace, timeToMinute } from "@/lib/prayer/types";
import { buildPrayerToday } from "@/lib/bot/prayer-text";

const payload = {
  meta: {
    region: { slug: "toshkent-shahri", name: "Toshkent shahri", parent: null },
    date: "2026-12-16",
    now: "04:30",
    urls: { canonical: "https://namoz-vaqti.uz/lotin/namoz-vaqtlari/toshkent-shahri" },
  },
  today: {
    times: { bomdod: "05:45", quyosh: "07:15", peshin: "12:20", asr: "15:10", shom: "17:35", xufton: "19:00" },
    current: null,
    next: { key: "bomdod", label: "Bomdod", time: "05:45" },
  },
  period_table: [
    { date: "16.12.2026", times: { bomdod: "05:45", quyosh: "07:15", peshin: "12:20", asr: "15:10", shom: "17:35", xufton: "19:00" } },
  ],
};

describe("prayer source", () => {
  it("keeps all six official times and converts period dates", () => {
    const data = parsePrayerApi(payload, "2026-12-16T00:00:00Z");
    expect(data.times.bomdod).toBe("05:45");
    expect(data.times.xufton).toBe("19:00");
    expect(data.days[0]?.date).toBe("2026-12-16");
    expect(data.sourceUrl).toContain("namoz-vaqti.uz");
  });

  it("rejects malformed times instead of displaying them", () => {
    expect(() => parsePrayerApi({ ...payload, today: { ...payload.today, times: { ...payload.today.times, asr: "25:90" } } }, "now")).toThrow();
  });

  it("uses the city, district and then region schedule without duplicates", () => {
    expect(prayerRegionCandidates({ slug: "toshkent", location_type: "shahar", regions: { slug: "toshkent-shahri" } })).toEqual([
      "toshkent-shahri",
    ]);
    expect(prayerRegionCandidates({ slug: "qoraqalpogiston-respublikasi" })).toEqual(["qoraqalpogiston"]);
  });
});

describe("prayer reminder timing", () => {
  it("sends at prayer time with no advance offset", () => {
    expect(prayerReminderDue("12:20", "12:20", 0)).toBe(true);
    expect(prayerReminderDue("12:20", "12:19", 0)).toBe(false);
  });

  it("sends 15 minutes before when selected", () => {
    expect(prayerReminderDue("12:20", "12:05", 15)).toBe(true);
    expect(prayerReminderDue("12:20", "12:04", 15)).toBe(false);
  });

  it("allows a five-minute catch-up but no later delivery", () => {
    expect(prayerReminderDue("12:20", "12:24", 0)).toBe(true);
    expect(prayerReminderDue("12:20", "12:25", 0)).toBe(false);
  });

  it("parses only valid clock values", () => {
    expect(timeToMinute("23:59")).toBe(1439);
    expect(() => timeToMinute("24:00")).toThrow();
  });
});

describe("prayer message", () => {
  it("shows the selected place, source and every displayed prayer", () => {
    const text = buildPrayerToday(parsePrayerApi(payload, "2026-12-16T00:00:00Z"), "uz", "Toshkent shahri");
    for (const name of ["Bomdod", "Quyosh", "Peshin", "Asr", "Shom", "Xufton"]) expect(text).toContain(name);
    expect(text).toContain("Toshkent shahri");
    expect(text).toContain("namoz-vaqti.uz");
  });
});

describe("reminders follow the chosen place", () => {
  it("sends only for the place the person has chosen now", () => {
    expect(reminderMatchesChosenPlace(7, 7)).toBe(true);
    expect(reminderMatchesChosenPlace(7, 12)).toBe(false);
    expect(reminderMatchesChosenPlace(7, null)).toBe(false);
  });
});
