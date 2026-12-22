import type { DailyPoint, HourlyPoint, IconKey, WeatherSnapshot } from "./types";

export class WeatherParseError extends Error {}

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&hellip;": "…",
  "&mdash;": "—",
  "&ndash;": "–",
  "&minus;": "-",
  "&amp;": "&",
  "&quot;": '"',
  "&#039;": "'",
  "&apos;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&laquo;": "«",
  "&raquo;": "»",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&[a-z]+;|&#0?39;/gi, (e) => ENTITIES[e] ?? e);
}

function text(html: string | undefined | null): string | null {
  if (!html) return null;
  const t = decodeEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
  return t.length ? t : null;
}

function num(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = s.replace(/[−–]/g, "-").match(/[-+]?\d+(?:[.,]\d+)?/);
  return m ? Number(m[0].replace(",", ".")) : null;
}

function range(s: string | null): { min: number | null; max: number | null } {
  if (!s) return { min: null, max: null };
  const nums = s.replace(/[−–]/g, "-").match(/[-+]?\d+(?:[.,]\d+)?/g);
  if (!nums || nums.length === 0) return { min: null, max: null };
  const values = nums.map((n) => Number(n.replace(",", ".")));
  return { min: Math.min(...values), max: Math.max(...values) };
}

function between(html: string, startMarker: string, endMarkers: string[]): string | null {
  const i = html.indexOf(startMarker);
  if (i < 0) return null;
  let end = html.length;
  for (const m of endMarkers) {
    const j = html.indexOf(m, i + startMarker.length);
    if (j > 0 && j < end) end = j;
  }
  return html.slice(i, end);
}

function first(html: string, re: RegExp): string | null {
  const m = html.match(re);
  return m?.[1] ?? null;
}

const LUCIDE_TO_ICON: Array<[RegExp, IconKey]> = [
  [/cloud-lightning|zap|storm/, "storm"],
  [/snow/, "snow"],
  [/drizzle/, "drizzle"],
  [/rain|showers/, "rain"],
  [/fog|haze/, "fog"],
  [/cloud-sun/, "cloud-sun"],
  [/cloud-moon/, "cloud-moon"],
  [/clouds/, "clouds"],
  [/cloud/, "cloud"],
  [/moon/, "moon"],
  [/sun/, "sun"],
  [/wind/, "wind"],
];

export function iconFromLucide(name: string | null): IconKey {
  if (!name) return "unknown";
  for (const [re, key] of LUCIDE_TO_ICON) if (re.test(name)) return key;
  return "unknown";
}

export function iconFromCondition(condition: string | null): IconKey {
  if (!condition) return "unknown";
  const c = condition.toLowerCase();
  if (/momaqaldiroq|chaqmoq|bo.ron/.test(c)) return "storm";
  if (/qor/.test(c)) return "snow";
  if (/shivalab|mayda yomg/.test(c)) return "drizzle";
  if (/yomg|jala/.test(c)) return "rain";
  if (/tuman/.test(c)) return "fog";
  if (/qisman|yengil|ochiq.*bulut|bulutli, lekin|siyrak/.test(c)) return "cloud-sun";
  if (/qalin bulut|bulutli$|to.liq bulut|tund/.test(c)) return "clouds";
  if (/bulut/.test(c)) return "cloud";
  if (/ochiq|quyosh/.test(c)) return "sun";
  return "unknown";
}

function svgIcon(html: string): { lucide: string | null; title: string | null } {
  const svg = first(html, /(<svg[\s\S]*?<\/svg>)/);
  if (!svg) return { lucide: null, title: null };
  const lucide = first(svg, /lucide-([a-z0-9-]+?)-icon/);
  const title = text(first(svg, /<title>([\s\S]*?)<\/title>/));
  return { lucide, title };
}

function labeledValues(html: string, labelClass: string, valueClass: string) {
  const out: Array<{ label: string; value: string }> = [];
  const re = new RegExp(
    `<span class="${labelClass}"[^>]*>([\\s\\S]*?)</span>\\s*<b class="${valueClass}">([\\s\\S]*?)</b>`,
    "g",
  );
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    out.push({ label: text(m[1]) ?? "", value: text(m[2]) ?? "" });
  }
  return out;
}

function pick(pairs: Array<{ label: string; value: string }>, key: RegExp): string | null {
  return pairs.find((p) => key.test(p.label))?.value ?? null;
}

function minutesBetween(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const [ah = NaN, am = NaN] = a.split(":").map(Number);
  const [bh = NaN, bm = NaN] = b.split(":").map(Number);
  if ([ah, am, bh, bm].some((n) => Number.isNaN(n))) return null;
  const diff = bh * 60 + bm - (ah * 60 + am);
  return diff > 0 ? diff : null;
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function parseObHavoPage(
  html: string,
  meta: { location_id: number; location_name: string; source_url: string; fetched_at: string },
): WeatherSnapshot {
  const today = between(html, 'id="obhavo-today-live"', ['id="obhavo-probability-live"', 'id="obhavo-aqi-live"', 'id="obhavo-hourly-live"']);
  if (!today) throw new WeatherParseError("Bugungi ob-havo bloki topilmadi");

  const localDate = first(today, /data-local-date="(\d{4}-\d{2}-\d{2})"/);
  const temperature = num(text(first(today, /class="ot-temp">([\s\S]*?)<\/div>/)));
  const condition = text(first(today, /class="ot-desc">([\s\S]*?)<\/div>/));
  if (temperature === null) throw new WeatherParseError("Harorat qiymati topilmadi");

  const pills = labeledValues(today, "ot-label", "ot-val");
  const astroCols = today.split('class="ot-astro__col"').slice(1);
  const astro = (col: string | undefined) => {
    if (!col) return { rise: null as string | null, set: null as string | null };
    const times = [...col.matchAll(/<b>\s*(\d{1,2}:\d{2})\s*<\/b>/g)].map((m) => m[1]);
    return { rise: times[0] ?? null, set: times[1] ?? null };
  };
  const sunCol = astroCols.find((c) => /Quyosh/.test(c));
  const moonCol = astroCols.find((c) => /Oy</.test(c) || /title">Oy/.test(c));
  const sun = astro(sunCol);
  const moon = astro(moonCol);
  const moonPhase = text(first(today, /class="ot-moon">[\s\S]*?<b>([\s\S]*?)<\/b>/));
  const dayRange = range(text(first(today, /class="ot-tday">[\s\S]*?<b class="ot-val">([\s\S]*?)<\/b>/)));
  const nightRange = range(text(first(today, /class="ot-tnight">[\s\S]*?<b class="ot-val">([\s\S]*?)<\/b>/)));
  const todayIcon = svgIcon(today);

  const prob = between(html, 'id="obhavo-probability-live"', ['id="obhavo-aqi-live"', 'id="obhavo-hourly-live"']);
  const precipitationProbability = prob ? num(first(prob, /obhavo-probability-value">([\s\S]*?)<\/span>/)) : null;
  const precipitationNote = prob ? text(first(prob, /obhavo-probability-tip">([\s\S]*?)<\/span>/))?.replace(/^\(|\)$/g, "") ?? null : null;

  const aqiBlock = between(html, 'id="obhavo-aqi-live"', ['id="obhavo-hourly-live"', 'id="obhavo-weekly-live"']);
  const airQuality = aqiBlock
    ? {
        aqi: num(first(aqiBlock, /obhavo-aqi-value"[^>]*>([\s\S]*?)<\/span>/)),
        label: text(first(aqiBlock, /obhavo-aqi-label">[\s\S]*?<b>([\s\S]*?)<\/b>/)),
        level: first(aqiBlock, /obhavo-aqi-card aqi--([a-z-]+)/),
      }
    : null;

  const hourlyBlock = between(html, 'id="obhavo-hourly-live"', ['id="obhavo-weekly-live"']) ?? "";
  const hourly: HourlyPoint[] = [];
  let dayOffset = 0;
  let prevMinutes = -1;
  for (const card of hourlyBlock.split('class="hourly-card"').slice(1)) {
    const time = text(first(card, /class="hour-time">([\s\S]*?)<\/div>/));
    if (!time) continue;
    const [h = 0, m = 0] = time.split(":").map(Number);
    const minutes = h * 60 + (m || 0);
    if (prevMinutes >= 0 && minutes < prevMinutes) dayOffset += 1;
    prevMinutes = minutes;
    hourly.push({
      time,
      datetime: localDate ? `${addDays(localDate, dayOffset)}T${time}` : null,
      temperature: num(text(first(card, /class="hour-temp">([\s\S]*?)<\/div>/))),
      wind_speed: num(text(first(card, /class="hour-wind">([\s\S]*?)<\/div>/))),
      icon: iconFromLucide(svgIcon(card).lucide),
    });
  }

  const weeklyBlock = between(html, 'id="obhavo-weekly-live"', ['</section>']) ?? "";
  const daily: DailyPoint[] = [];
  for (const card of weeklyBlock.split("<article").slice(1)) {
    if (!/ow-card/.test(card)) continue;
    const stats = labeledValues(card, "ow-label", "ow-val");
    const cond = text(first(card, /class="ow-desc">([\s\S]*?)<\/div>/));
    const icon = svgIcon(card);
    daily.push({
      date: first(card, /data-local-date="(\d{4}-\d{2}-\d{2})"/),
      label: text(first(card, /<time[^>]*>([\s\S]*?)<\/time>/)),
      condition: cond ?? icon.title,
      icon: iconFromCondition(cond ?? icon.title) !== "unknown" ? iconFromCondition(cond ?? icon.title) : iconFromLucide(icon.lucide),
      temperature_max: num(text(first(card, /class="ow-max">([\s\S]*?)<\/span>\s*<span class="ow-sep"/))),
      temperature_min: num(text(first(card, /class="ow-min">([\s\S]*?)<\/span>\s*<\/div>/))),
      humidity: num(pick(stats, /Namlik/i)),
      precipitation_probability: num(pick(stats, /ingarchilik/i)),
      wind_speed: num(pick(stats, /Shamol/i)),
      pressure_mm: num(pick(stats, /Bosim/i)),
    });
  }

  if (hourly.length === 0 && daily.length === 0) {
    throw new WeatherParseError("Soatlik va kunlik prognoz topilmadi");
  }

  const currentIcon = iconFromCondition(condition);
  return {
    location_id: meta.location_id,
    location_name: meta.location_name,
    source_url: meta.source_url,
    source_local_date: localDate,
    fetched_at: meta.fetched_at,
    is_stale: false,
    current: {
      temperature,
      feels_like: num(pick(pills, /Seziladi/i)),
      condition,
      icon: currentIcon !== "unknown" ? currentIcon : iconFromLucide(todayIcon.lucide),
      humidity: num(pick(pills, /Namlik/i)),
      pressure_mm: num(pick(pills, /Bosim/i)),
      wind_speed: num(pick(pills, /Shamol/i)),
      wind_direction: null,
      cloud_cover: null,
      precipitation_probability: precipitationProbability,
      precipitation_note: precipitationNote,
      precipitation_amount: null,
      temperature_min: nightRange.min ?? dayRange.min,
      temperature_max: dayRange.max ?? nightRange.max,
      day_range: dayRange,
      night_range: nightRange,
    },
    astro: {
      sunrise: sun.rise,
      sunset: sun.set,
      day_length_minutes: minutesBetween(sun.rise, sun.set),
      moonrise: moon.rise,
      moonset: moon.set,
      moon_phase: moonPhase,
    },
    air_quality: airQuality && airQuality.aqi !== null ? airQuality : null,
    uv_index: null,
    hourly,
    daily,
  };
}
