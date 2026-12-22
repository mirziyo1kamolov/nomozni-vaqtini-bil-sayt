import { describe, expect, it } from "vitest";

import { LANGS } from "@/lib/bot/i18n";
import { districtKeyboard, languageKeyboard, mainKeyboard, regionKeyboard } from "@/lib/bot/keyboards";
import {
  ALL_DAYS,
  decodeDraft,
  encodeDraft,
  initialLastSent,
  isDue,
  isoWeekday,
  maskToDays,
  nextStep,
  parseTime,
  repeatLabel,
  repeatTypeOf,
  rmCb,
  WEEKDAYS,
  WEEKENDS,
} from "@/lib/bot/reminders";

describe("main menu", () => {
  it("puts prayer first and keeps weather tools in a compact two-column menu", () => {
    for (const lang of LANGS) {
      expect(mainKeyboard(lang, false).keyboard.map((r) => r.length)).toEqual([2, 2, 2, 2]);
      expect(mainKeyboard(lang, false).resize_keyboard).toBe(true);
    }
  });

  it("adds the admin panel row only for admins", () => {
    expect(mainKeyboard("uz", true).keyboard.map((r) => r.length)).toEqual([2, 2, 2, 2, 1]);
  });

  it("offers the languages as reply buttons: Uzbek, English, Russian", () => {
    expect(languageKeyboard().keyboard.map((r) => r[0]?.text)).toEqual(["🇺🇿 Oʻzbekcha", "🇬🇧 English", "🇷🇺 Русский"]);
  });
});

describe("location picker", () => {
  const regions = [
    { id: 1, slug: "qoraqalpogiston-respublikasi", name_uz: "Qoraqalpogʻiston Respublikasi", name_ru: null, name_en: null },
    { id: 2, slug: "andijon-viloyati", name_uz: "Andijon viloyati", name_ru: null, name_en: null },
    { id: 14, slug: "toshkent-shahri", name_uz: "Toshkent shahri", name_ru: null, name_en: null },
  ];

  it("lists regions in the brief's order, two per row, with cancel at the bottom", () => {
    const kb = regionKeyboard("uz", regions, (id) => `region:${id}:0`, "x").inline_keyboard;
    expect(kb[0]?.map((b) => b.text)).toEqual(["Andijon", "Toshkent shahri"]);
    expect(kb[1]?.map((b) => b.text)).toEqual(["Qoraqalpogʻiston"]);
    expect(kb.at(-1)?.[0]?.callback_data).toBe("x");
  });

  it("pages long district lists and keeps back + cancel", () => {
    const places = Array.from({ length: 15 }, (_, i) => ({ id: i + 1, label: `D${i + 1}` }));
    const cb = { place: (id: number) => `district:${id}`, page: (p: number) => `region:6:${p}`, back: "regs", cancel: "x" };
    const kb = districtKeyboard("uz", places, 0, cb).inline_keyboard;
    expect(kb.slice(0, 6).every((r) => r.length === 2)).toBe(true);
    expect(kb.at(-2)?.map((b) => b.text)).toEqual(["1/2", "➡️"]);
    expect(kb.at(-1)?.map((b) => b.callback_data)).toEqual(["regs", "x"]);
  });
});

describe("reminder time", () => {
  it("accepts HH:MM times and rejects impossible ones", () => {
    expect(parseTime("07:30")).toBe(450);
    expect(parseTime("7:05")).toBe(425);
    expect(parseTime("23:59")).toBe(1439);
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("07:60")).toBeNull();
    expect(parseTime("7")).toBeNull();
    expect(parseTime("salom")).toBeNull();
  });
});

describe("reminder days", () => {
  it("maps repeat choices to weekdays", () => {
    expect(maskToDays(ALL_DAYS)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(maskToDays(WEEKDAYS)).toEqual([1, 2, 3, 4, 5]);
    expect(maskToDays(WEEKENDS)).toEqual([6, 7]);
    expect(repeatTypeOf(ALL_DAYS)).toBe("daily");
    expect(repeatTypeOf(0b0000101)).toBe("custom");
    expect(repeatLabel(0b0000101, "uz")).toBe("Du, Ch");
  });

  it("uses ISO weekdays (17 Nov 2026 is a Tuesday)", () => {
    expect(isoWeekday("2026-11-17")).toBe(2);
    expect(isoWeekday("2026-11-22")).toBe(7);
  });
});

describe("reminder schedule", () => {
  const r = { minute_of_day: 420, selected_days: [1, 2, 3, 4, 5, 6, 7], is_active: true, last_sent_on: null };

  it("sends at the chosen Tashkent time", () => {
    expect(isDue(r, { date: "2026-11-17", minute: 419 })).toBe(false);
    expect(isDue(r, { date: "2026-11-17", minute: 420 })).toBe(true);
  });

  it("sends only once per day", () => {
    expect(isDue({ ...r, last_sent_on: "2026-11-17" }, { date: "2026-11-17", minute: 421 })).toBe(false);
    expect(isDue({ ...r, last_sent_on: "2026-11-16" }, { date: "2026-11-17", minute: 421 })).toBe(true);
  });

  it("skips days that were not chosen and switched-off reminders", () => {
    expect(isDue({ ...r, selected_days: [6, 7] }, { date: "2026-11-17", minute: 420 })).toBe(false);
    expect(isDue({ ...r, is_active: false }, { date: "2026-11-17", minute: 420 })).toBe(false);
  });

  it("does not fire immediately when created after today's time", () => {
    expect(initialLastSent(420, { date: "2026-11-17", minute: 600 })).toBe("2026-11-17");
    expect(initialLastSent(1200, { date: "2026-11-17", minute: 600 })).toBeNull();
  });
});

describe("reminder wizard draft", () => {
  it("round-trips through callback data within Telegram's 64-byte limit", () => {
    const d = { loc: 121, min: 1439, mask: 127, edit: 987654 };
    expect(decodeDraft(encodeDraft(d))).toEqual(d);
    expect(new TextEncoder().encode(rmCb("pick", 127, d)).length).toBeLessThanOrEqual(64);
  });

  it("rejects tampered values", () => {
    expect(decodeDraft("1.5000.127.0").min).toBe(-1);
    expect(decodeDraft("x.y")).toEqual({ loc: 0, min: -1, mask: 0, edit: 0 });
  });

  it("asks place → time → days → summary", () => {
    expect(nextStep({ loc: 0, min: -1, mask: 0, edit: 0 })).toBe("place");
    expect(nextStep({ loc: 59, min: -1, mask: 0, edit: 0 })).toBe("time");
    expect(nextStep({ loc: 59, min: 420, mask: 0, edit: 0 })).toBe("days");
    expect(nextStep({ loc: 59, min: 420, mask: 127, edit: 0 })).toBe("summary");
  });
});
