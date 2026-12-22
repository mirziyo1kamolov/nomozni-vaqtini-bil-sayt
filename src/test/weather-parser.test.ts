import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { parseObHavoPage, WeatherParseError } from "@/lib/weather/parser";

const html = readFileSync(resolve(__dirname, "fixtures/asaka.html"), "utf8");
const meta = {
  location_id: 13,
  location_name: "Asaka",
  source_url: "https://ob-havo-uz.com/andijon-viloyati/asaka-ob-havo/",
  fetched_at: "2026-11-17T11:30:00Z",
};

describe("ob-havo-uz.com page reader", () => {
  const w = parseObHavoPage(html, meta);

  it("reads the current weather exactly as published", () => {
    expect(w.current.temperature).toBe(14);
    expect(w.current.condition).toBe("Qalin bulut");
    expect(w.current.feels_like).toBe(12);
    expect(w.current.humidity).toBe(36);
    expect(w.current.pressure_mm).toBe(767);
    expect(w.current.wind_speed).toBe(2);
    expect(w.current.day_range).toEqual({ min: 13, max: 16 });
    expect(w.current.night_range).toEqual({ min: 6, max: 8 });
    expect(w.source_local_date).toBe("2026-11-17");
  });

  it("reads sun, moon, precipitation and air quality", () => {
    expect(w.astro.sunrise).toBe("06:59");
    expect(w.astro.sunset).toBe("16:52");
    expect(w.astro.day_length_minutes).toBe(593);
    expect(w.astro.moon_phase).toBe("Birinchi chorak (yarim oy)");
    expect(w.current.precipitation_probability).toBe(0);
    expect(w.air_quality?.aqi).toBe(2);
    expect(w.air_quality?.label).toBe("Qoniqarli");
  });

  it("reads 24 hourly points and rolls dates over midnight", () => {
    expect(w.hourly).toHaveLength(24);
    expect(w.hourly[0]).toMatchObject({ time: "17:00", temperature: 13, wind_speed: 1, datetime: "2026-11-17T17:00" });
    expect(w.hourly.find((h) => h.time === "00:00")?.datetime).toBe("2026-11-18T00:00");
  });

  it("reads only the days the source publishes (8), never padding to 14", () => {
    expect(w.daily).toHaveLength(8);
    expect(w.daily[1]).toMatchObject({
      date: "2026-11-18",
      temperature_max: 16,
      temperature_min: 8,
      humidity: 27,
      precipitation_probability: 0,
      wind_speed: 2,
      pressure_mm: 770,
    });
  });

  it("refuses pages without weather data instead of inventing values", () => {
    expect(() => parseObHavoPage("<html><body>Sahifa topilmadi</body></html>", meta)).toThrow(WeatherParseError);
  });
});
