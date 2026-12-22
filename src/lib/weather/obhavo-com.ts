// Reads the JSON that ob-havo.com's own pages load (POST /v1/weather-for-location/) into a
// WeatherSnapshot. Pure: no network. Values the source does not publish stay null.
import type { DailyPoint, HourlyPoint, IconKey, WeatherSnapshot } from "./types";

export class ObHavoComError extends Error {}

/** Uzbek condition names exactly as ob-havo.com shows them (keyed by its weather code). */
export const UZ_CONDITION: Record<string, string> = {
  "113": "Ochiq havo", "1113": "Quyoshli", "116": "Qisman bulutli", "119": "Bulutli", "122": "Serbulut",
  "125": "G‘ubor", "128": "Changli g‘ubor", "131": "Uchuvchi chang", "134": "Chang bo‘roni", "137": "Qum bo‘roni",
  "140": "Kuchli qum bo‘roni", "143": "Tuman", "146": "Tutun", "149": "Tutunli tuman", "152": "Smog", "155": "Kuchli smog",
  "158": "Sahara changi", "161": "Chang", "176": "Qisman yomg‘ir yog‘ish ehtimoli", "179": "Qisman qor yog‘ish ehtimoli",
  "182": "Qisman qorli yomg‘ir ehtimoli", "185": "Qisman muzli yomg‘ir ehtimoli", "200": "Momaqaldiroq ehtimoli",
  "227": "Shamol aralash qor", "230": "Bo‘ron", "248": "Tuman", "260": "Sovuq tuman", "263": "Qisman kuchsiz yomg‘ir",
  "266": "Kuchsiz yomg‘ir", "281": "Muzli yomg‘ir", "284": "Kuchli muzli yomg‘ir", "293": "Kuchsiz yomg‘ir",
  "296": "Kuchsiz yomg‘ir", "299": "Vaqti-vaqti bilan o‘rtacha yomg‘ir", "302": "O‘rtacha yomg‘ir",
  "305": "Vaqti-vaqti bilan kuchli yomg‘ir", "308": "Kuchli yomg‘ir", "311": "Kuchsiz sovuq yomg‘ir",
  "314": "O‘rtacha yoki kuchli sovuq yomg‘ir", "317": "Kuchsiz qorli yomg‘ir", "320": "O‘rtacha yoki kuchli qorli yomg‘ir",
  "323": "Qisman kuchsiz qor", "326": "Kuchsiz qor", "329": "Qisman o‘rtacha qor", "332": "O‘rtacha qor",
  "335": "Qisman kuchli qor", "338": "Kuchli qor", "350": "Do‘l", "353": "Kuchsiz jala", "356": "O‘rtacha yoki kuchli jala",
  "359": "Shiddatli jala", "362": "Kuchsiz qorli yomg‘ir bo‘roni", "365": "Qorli yomg‘ir bo‘roni", "368": "Kuchsiz qor bo‘roni",
  "371": "O‘rtacha yoki kuchli qor bo‘roni", "374": "Muzli jala", "377": "Kuchli muzli jala", "386": "Momaqaldiroq",
  "389": "Kuchli yomg‘ir va momaqaldiroq", "392": "Qor va momaqaldiroq", "395": "O‘rtacha yoki kuchli qor va momaqaldiroq",
};

const SNOW = new Set([179, 182, 185, 227, 230, 317, 320, 323, 326, 329, 332, 335, 338, 350, 362, 365, 368, 371, 374, 377]);
const LIGHT_RAIN = new Set([176, 263, 266, 281, 284, 293, 296, 311, 353]);
const RAIN = new Set([299, 302, 305, 308, 314, 356, 359]);
const STORM = new Set([200, 386, 389, 392, 395]);

export function iconFromCode(code: number | null, night = false): IconKey {
  if (code === null || Number.isNaN(code)) return "unknown";
  if (code === 113 || code === 1113) return night ? "moon" : "sun";
  if (code === 116) return night ? "cloud-moon" : "cloud-sun";
  if (code === 119) return "cloud";
  if (code === 122) return "clouds";
  if (STORM.has(code)) return "storm";
  if (SNOW.has(code)) return "snow";
  if (RAIN.has(code)) return "rain";
  if (LIGHT_RAIN.has(code)) return "drizzle";
  if (code >= 125 && code <= 161) return "fog";
  if (code === 143 || code === 248 || code === 260) return "fog";
  return "unknown";
}

const n = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};
const ms = (kmph: unknown) => {
  const k = n(kmph);
  return k === null ? null : Math.round(k / 3.6);
};
const mm = (hpa: unknown) => {
  const h = n(hpa);
  return h === null ? null : Math.round(h * 0.750062);
};

/** "07:20 AM" → "07:20"; "No moonrise" → null. */
export function to24(s: unknown): string | null {
  const m = String(s ?? "").match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3]!.toUpperCase() === "PM") h += 12;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

const minutesOf = (hhmm: string | null) => (hhmm ? Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) : null);

/** WWO hourly "time" ("0", "300", "1500") → "HH:MM". */
const slotTime = (t: unknown) => {
  const v = String(t ?? "0").padStart(4, "0");
  return `${v.slice(0, 2)}:${v.slice(2, 4)}`;
};

type ApiHour = {
  time?: string;
  tempC?: string;
  windspeedKmph?: string;
  weatherCode?: string;
  humidity?: string;
  chanceofrain?: string;
  pressure?: string;
};
type ApiAstro = { sunrise?: string; sunset?: string; moonrise?: string; moonset?: string };
type ApiCurrent = {
  temp_C?: string;
  FeelsLikeC?: string;
  weatherCode?: string;
  humidity?: string;
  pressure?: string;
  windspeedKmph?: string;
  winddir16Point?: string;
  cloudcover?: string;
  precipMM?: string;
  uvIndex?: string;
};
type ApiDay = {
  date?: string;
  astronomy?: ApiAstro[];
  maxtempC?: string;
  mintempC?: string;
  uvIndex?: string;
  hourly?: ApiHour[];
};
type ApiResponse = {
  status?: number;
  data?: {
    current_condition?: ApiCurrent[];
    weather?: ApiDay[];
    time_zone?: Array<{ localtime?: string }>;
  };
};

export const HOURLY_POINTS = 24; // 3 days of 3-hour steps

const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
};
const max = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.max(...v) : null;
};

export function parseObHavoCom(
  json: unknown,
  meta: { location_id: number; location_name: string; source_url: string; fetched_at: string },
): WeatherSnapshot {
  const r = json as ApiResponse;
  const cc = r?.data?.current_condition?.[0];
  const days = r?.data?.weather ?? [];
  if (!cc || n(cc.temp_C) === null || !days.length) throw new ObHavoComError("Ob-havo ma'lumoti topilmadi");

  const localtime = r.data?.time_zone?.[0]?.localtime ?? null; // "2026-11-19 13:50"
  const localDate = localtime?.slice(0, 10) ?? days[0]?.date ?? null;
  const localMin = localtime ? Number(localtime.slice(11, 13)) * 60 + Number(localtime.slice(14, 16)) : null;
  const today = days.find((d) => d.date === localDate) ?? days[0]!;
  const astro: ApiAstro = today.astronomy?.[0] ?? {};
  const sunrise = to24(astro.sunrise);
  const sunset = to24(astro.sunset);
  const rise = minutesOf(sunrise);
  const set = minutesOf(sunset);
  const night = localMin !== null && rise !== null && set !== null && (localMin < rise || localMin >= set);

  const code = n(cc.weatherCode);
  const slotIndex = localMin === null ? 0 : Math.min(7, Math.floor(localMin / 180));
  const slot = today.hourly?.[slotIndex];

  const hourly: HourlyPoint[] = [];
  for (const d of days) {
    if (!d.date || (localDate && d.date < localDate)) continue;
    for (const h of d.hourly ?? []) {
      const time = slotTime(h.time);
      const m = minutesOf(time)!;
      if (d.date === localDate && localMin !== null && m + 180 <= localMin) continue; // slot already over
      const dr = minutesOf(to24(d.astronomy?.[0]?.sunrise));
      const ds = minutesOf(to24(d.astronomy?.[0]?.sunset));
      const isNight = dr !== null && ds !== null && (m < dr || m >= ds);
      hourly.push({
        time,
        datetime: `${d.date}T${time}`,
        temperature: n(h.tempC),
        wind_speed: ms(h.windspeedKmph),
        icon: iconFromCode(n(h.weatherCode), isNight),
      });
    }
  }

  const daily: DailyPoint[] = days.map((d) => {
    const hs = d.hourly ?? [];
    const noon = hs.find((h) => String(h.time) === "1200") ?? hs[Math.floor(hs.length / 2)];
    const dc = n(noon?.weatherCode);
    return {
      date: d.date ?? null,
      label: null,
      condition: dc !== null ? (UZ_CONDITION[String(dc)] ?? null) : null,
      icon: iconFromCode(dc),
      temperature_max: n(d.maxtempC),
      temperature_min: n(d.mintempC),
      humidity: avg(hs.map((h) => n(h.humidity))),
      precipitation_probability: max(hs.map((h) => n(h.chanceofrain))),
      wind_speed: max(hs.map((h) => ms(h.windspeedKmph))),
      pressure_mm: avg(hs.map((h) => mm(h.pressure))),
    };
  });

  const tmin = n(today.mintempC);
  const tmax = n(today.maxtempC);
  return {
    location_id: meta.location_id,
    location_name: meta.location_name,
    source_url: meta.source_url,
    source_local_date: localDate,
    fetched_at: meta.fetched_at,
    is_stale: false,
    current: {
      temperature: n(cc.temp_C),
      feels_like: n(cc.FeelsLikeC),
      condition: code !== null ? (UZ_CONDITION[String(code)] ?? null) : null,
      icon: iconFromCode(code, night),
      humidity: n(cc.humidity),
      pressure_mm: mm(cc.pressure),
      wind_speed: ms(cc.windspeedKmph),
      wind_direction: typeof cc.winddir16Point === "string" ? cc.winddir16Point : null,
      cloud_cover: n(cc.cloudcover),
      precipitation_probability: n(slot?.chanceofrain),
      precipitation_note: null,
      precipitation_amount: n(cc.precipMM),
      temperature_min: tmin,
      temperature_max: tmax,
      day_range: { min: tmin, max: tmax },
      night_range: { min: null, max: null },
    },
    astro: {
      sunrise,
      sunset,
      day_length_minutes: rise !== null && set !== null && set > rise ? set - rise : null,
      moonrise: to24(astro.moonrise),
      moonset: to24(astro.moonset),
      moon_phase: null,
    },
    air_quality: null,
    uv_index: n(cc.uvIndex),
    hourly: hourly.slice(0, HOURLY_POINTS),
    daily,
  };
}
