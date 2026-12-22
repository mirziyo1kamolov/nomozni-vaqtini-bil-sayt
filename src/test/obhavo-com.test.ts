import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { buildCurrent } from "@/lib/bot/weather-text";
import { iconFromCode, ObHavoComError, parseObHavoCom, to24 } from "@/lib/weather/obhavo-com";

const json = JSON.parse(readFileSync(resolve(__dirname, "fixtures/obhavo-com-chiroqchi.json"), "utf8"));
const meta = {
  location_id: 51,
  location_name: "Chiroqchi",
  source_url: "https://www.ob-havo.com/asia/uzbekistan/qashqadaryo/chiroqchi",
  fetched_at: "2026-11-19T08:50:00Z",
};

describe("ob-havo.com reader", () => {
  const w = parseObHavoCom(json, meta);

  it("reads the current weather as published, in metric units", () => {
    expect(w.current.temperature).toBe(24);
    expect(w.current.feels_like).toBe(21);
    expect(w.current.condition).toBe("Bulutli");
    expect(w.current.humidity).toBe(24);
    expect(w.current.pressure_mm).toBe(761); // 1015 hPa
    expect(w.current.wind_speed).toBe(1); // 4 km/h
    expect(w.current.temperature_min).toBe(12);
    expect(w.current.temperature_max).toBe(25);
    expect(w.source_local_date).toBe("2026-11-19");
  });

  it("converts sunrise/sunset to 24-hour time", () => {
    expect(w.astro.sunrise).toBe("07:20");
    expect(w.astro.sunset).toBe("17:16");
    expect(to24("12:05 AM")).toBe("00:05");
    expect(to24("No moonrise")).toBeNull();
  });

  it("starts the hourly list at the current 3-hour slot and spans 24 points", () => {
    expect(w.hourly).toHaveLength(24);
    expect(w.hourly[0]).toMatchObject({ datetime: "2026-11-19T12:00", temperature: 22 });
    expect(w.hourly[4]?.datetime).toBe("2026-11-20T00:00");
  });

  it("builds one block per published day", () => {
    expect(w.daily).toHaveLength(4);
    expect(w.daily[0]).toMatchObject({ date: "2026-11-19", temperature_max: 25, temperature_min: 12 });
  });

  it("maps weather codes to icons, with night variants", () => {
    expect(iconFromCode(113)).toBe("sun");
    expect(iconFromCode(113, true)).toBe("moon");
    expect(iconFromCode(308)).toBe("rain");
    expect(iconFromCode(338)).toBe("snow");
    expect(iconFromCode(389)).toBe("storm");
  });

  it("produces a card without naming the source", () => {
    const text = buildCurrent(w, { name: "Chiroqchi", region: "Qashqadaryo viloyati" }, "uz");
    expect(text).toContain("+24°C");
    expect(text).not.toMatch(/ob-havo\.com|ob-havo-uz/i);
  });

  it("refuses an empty answer instead of inventing values", () => {
    expect(() => parseObHavoCom({ status: 401, data: null }, meta)).toThrow(ObHavoComError);
  });
});

describe("districts without their own weather page", () => {
  const w = parseObHavoCom(json, meta);

  it("say which nearby place's weather is shown", () => {
    const text = buildCurrent(w, { name: "Gʻuzor", region: "Qashqadaryo viloyati", nearby: "Eng yaqin kuzatuv nuqtasi: Qarshi" }, "uz");
    expect(text.split("\n")[1]).toBe("📡 <i>Eng yaqin kuzatuv nuqtasi: Qarshi</i>");
  });

  it("places with their own page get no nearby note", () => {
    const text = buildCurrent(w, { name: "Chiroqchi", region: "Qashqadaryo viloyati", nearby: null }, "uz");
    expect(text).not.toContain("📡");
  });
});
