import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { LANG_LABEL, LANGS, T, guessLang, langFromLabel, menuAction } from "@/lib/bot/i18n";
import { buildCurrent, buildDaily, buildHourly, buildReminder, hourlyPages } from "@/lib/bot/weather-text";
import { parseObHavoPage } from "@/lib/weather/parser";

const w = parseObHavoPage(readFileSync(resolve(__dirname, "fixtures/asaka.html"), "utf8"), {
  location_id: 13,
  location_name: "Asaka",
  source_url: "https://ob-havo-uz.com/andijon-viloyati/asaka-ob-havo/",
  fetched_at: "2026-11-17T11:30:00Z",
});
const place = { name: "Asaka", region: "Andijon viloyati" };

describe("bot languages", () => {
  it("offers exactly Uzbek, Russian and English", () => {
    expect([...LANGS]).toEqual(["uz", "ru", "en"]);
  });

  it("recognises the language buttons", () => {
    expect(langFromLabel(LANG_LABEL.uz)).toBe("uz");
    expect(langFromLabel("🇺🇿 O‘zbekcha")).toBe("uz");
    expect(langFromLabel(LANG_LABEL.en)).toBe("en");
    expect(langFromLabel(LANG_LABEL.ru)).toBe("ru");
    expect(langFromLabel("salom")).toBeNull();
  });

  it("recognises every main menu button in every language", () => {
    for (const lang of LANGS) {
      for (const [action, label] of Object.entries(T[lang].menu)) {
        expect(menuAction(label)).toBe(action);
      }
    }
    expect(menuAction("salom")).toBeNull();
  });

  it("guesses the first language from Telegram settings", () => {
    expect(guessLang("ru")).toBe("ru");
    expect(guessLang("en-US")).toBe("en");
    expect(guessLang(undefined)).toBe("uz");
  });
});

describe("weather messages", () => {
  it("writes the current weather in the chosen language", () => {
    expect(buildCurrent(w, place, "uz")).toContain(`${T.uz.w.humidity}: 36%`);
    expect(buildCurrent(w, place, "ru")).toContain("Влажность: 36%");
    expect(buildCurrent(w, place, "en")).toContain("Humidity: 36%");
    expect(buildCurrent(w, place, "ru")).toContain("Пасмурно");
    expect(buildCurrent(w, place, "uz")).toContain("Quyosh chiqishi: 06:59");
  });

  it("shows at most 7 days in the daily forecast, starting with today", () => {
    const text = buildDaily(w, place, "uz");
    expect(text).toContain("Bugun — 17-noyabr");
    expect(text).toContain("Ertaga — 18-noyabr");
    expect(text.match(/📅 <b>[^<]+ — /g)?.length).toBe(7);
  });

  it("pages the hourly forecast 8 hours at a time", () => {
    expect(hourlyPages(w)).toBe(3);
    const page = buildHourly(w, place, "en", 0);
    expect(page.match(/<code>\d\d:\d\d<\/code>/g)?.length).toBe(8);
  });

  it("never reveals the data source to users", () => {
    for (const lang of ["uz", "ru", "en"] as const) {
      for (const text of [
        buildCurrent(w, place, lang),
        buildDaily(w, place, lang),
        buildHourly(w, place, lang, 0),
        buildReminder(w, place, lang, 7 * 60),
      ]) {
        expect(text).not.toContain("ob-havo-uz.com");
        expect(text).not.toContain("ob-havo-uz");
      }
    }
  });

  it("greets by the reminder time and sends tomorrow's weather in the evening", () => {
    expect(buildReminder(w, place, "uz", 7 * 60)).toContain("Xayrli tong");
    expect(buildReminder(w, place, "ru", 13 * 60)).toContain("Добрый день");
    const evening = buildReminder(w, place, "en", 20 * 60);
    expect(evening).toContain("Good evening");
    expect(evening).toContain("Tomorrow's weather");
  });
});
