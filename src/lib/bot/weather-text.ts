// Builds Telegram (HTML) weather messages from a parsed ob-havo-uz.com snapshot in the user's language.
// Lines whose value the source did not publish are left out instead of being guessed.
import { fmtTemp, ICON_EMOJI, tashkentNow } from "@/lib/weather/format";
import type { DailyPoint, WeatherSnapshot } from "@/lib/weather/types";
import { AIR_LEVEL, CONDITION, dayHeading, shortDate, T, updatedLabel, type Lang } from "./i18n";
import { greetingKind } from "./reminders";

export const esc = (s: string | null | undefined) =>
  (s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type Place = { name: string; region?: string | null; nearby?: string | null };

export const DAILY_DAYS = 7;
export const HOURLY_PAGE = 8;

const has = (x: number | null | undefined): x is number => x !== null && x !== undefined;
const tC = (x: number | null | undefined) => `${fmtTemp(x)}C`;

function condition(lang: Lang, icon: WeatherSnapshot["current"]["icon"], uzText: string | null) {
  if (lang === "uz" && uzText) return uzText;
  return CONDITION[lang][icon];
}

export function placeLine(p: Place) {
  const near = p.nearby ? `\n📡 <i>${esc(p.nearby)}</i>` : "";
  return `📍 <b>${esc(p.name)}</b>${p.region ? ` · ${esc(p.region)}` : ""}${near}`;
}

function todayOf(w: WeatherSnapshot) {
  return w.source_local_date ?? tashkentNow(new Date(w.fetched_at)).date;
}

function footer(w: WeatherSnapshot, lang: Lang) {
  const t = T[lang].w;
  const stale = w.is_stale ? `\n⚠️ <i>${t.stale}</i>` : "";
  return `${stale}\n\n🕒 ${t.updated}: ${updatedLabel(w.fetched_at, lang)}`;
}

function airLine(w: WeatherSnapshot, lang: Lang) {
  if (w.air_quality?.aqi == null) return null;
  const label = (w.air_quality.level && AIR_LEVEL[lang][w.air_quality.level]) || w.air_quality.label || "—";
  return `🌿 ${T[lang].w.air}: ${esc(label)} (AQI ${w.air_quality.aqi})`;
}

/** Current weather card (shown after a location is chosen and on refresh). */
export function buildCurrent(w: WeatherSnapshot, p: Place, lang: Lang) {
  const t = T[lang].w;
  const c = w.current;
  const lines: (string | null)[] = [
    placeLine(p),
    "",
    `${ICON_EMOJI[c.icon]} <b>${tC(c.temperature)}</b> — ${esc(condition(lang, c.icon, c.condition))}`,
    has(c.feels_like) ? `🥵 ${t.feels}: ${tC(c.feels_like)}` : null,
    has(c.temperature_min) ? `🌡 ${t.min}: ${tC(c.temperature_min)}` : null,
    has(c.temperature_max) ? `🔺 ${t.max}: ${tC(c.temperature_max)}` : null,
    has(c.humidity) ? `💧 ${t.humidity}: ${c.humidity}%` : null,
    has(c.wind_speed) ? `🌬 ${t.wind}: ${c.wind_speed} ${t.ms}` : null,
    has(c.pressure_mm) ? `📊 ${t.pressure}: ${c.pressure_mm} ${t.pressureUnit}` : null,
    has(c.precipitation_probability) ? `🌧 ${t.precipChance}: ${c.precipitation_probability}%` : null,
    airLine(w, lang),
    w.astro.sunrise ? `🌅 ${t.sunrise}: ${w.astro.sunrise}` : null,
    w.astro.sunset ? `🌇 ${t.sunset}: ${w.astro.sunset}` : null,
  ];
  return lines.filter((l) => l !== null).join("\n") + footer(w, lang);
}

function dayBlock(d: DailyPoint, todayIso: string, lang: Lang) {
  const t = T[lang].w;
  const heading = d.date ? dayHeading(d.date, todayIso, lang) : esc(d.label ?? "");
  return [
    `📅 <b>${heading}</b>`,
    `${ICON_EMOJI[d.icon]} ${tC(d.temperature_max)} · ${esc(condition(lang, d.icon, d.condition))}`,
    has(d.temperature_min) ? `🌡 ${t.min}: ${tC(d.temperature_min)}` : null,
    has(d.temperature_max) ? `🌡 ${t.max}: ${tC(d.temperature_max)}` : null,
    has(d.humidity) ? `💧 ${t.humidity}: ${d.humidity}%` : null,
    has(d.wind_speed) ? `🌬 ${t.wind}: ${d.wind_speed} ${t.ms}` : null,
    has(d.precipitation_probability) ? `🌧 ${t.precip}: ${d.precipitation_probability}%` : null,
  ]
    .filter((l) => l !== null)
    .join("\n");
}

/** Up to 7 days, one block per day. */
export function buildDaily(w: WeatherSnapshot, p: Place, lang: Lang) {
  const t = T[lang].w;
  const today = todayOf(w);
  const days = w.daily.filter((d) => !d.date || d.date >= today).slice(0, DAILY_DAYS);
  const body = days.length ? days.map((d) => dayBlock(d, today, lang)).join("\n\n") : t.noDaily;
  return `📅 <b>${t.dailyTitle}</b>\n${placeLine(p)}\n\n${body}${footer(w, lang)}`;
}

export function hourlyPages(w: WeatherSnapshot) {
  return Math.max(1, Math.ceil(w.hourly.length / HOURLY_PAGE));
}

/** One page of the hourly forecast; a date line is added whenever the day changes. */
export function buildHourly(w: WeatherSnapshot, p: Place, lang: Lang, page = 0) {
  const t = T[lang].w;
  const pages = hourlyPages(w);
  const pg = Math.min(Math.max(0, page), pages - 1);
  const slice = w.hourly.slice(pg * HOURLY_PAGE, (pg + 1) * HOURLY_PAGE);
  const lines = [`🕒 <b>${t.hourlyTitle}</b>${pages > 1 ? ` · ${pg + 1}/${pages}` : ""}`, placeLine(p)];
  let lastDate: string | null = null;
  for (const h of slice) {
    const date = h.datetime?.slice(0, 10) ?? null;
    if (date && date !== lastDate) {
      lines.push("", `📅 <b>${shortDate(date, lang)}</b>`);
      lastDate = date;
    }
    const wind = has(h.wind_speed) ? ` · 🌬 ${h.wind_speed} ${t.ms}` : "";
    lines.push(`<code>${esc(h.time)}</code> — ${ICON_EMOJI[h.icon]} <b>${tC(h.temperature)}</b>${wind}`);
  }
  if (!slice.length) lines.push("", t.noHourly);
  return lines.join("\n") + footer(w, lang);
}

/**
 * Daily reminder text. Morning/day reminders describe today; evening reminders (from 17:00)
 * describe tomorrow when the source has it.
 */
export function buildReminder(w: WeatherSnapshot, p: Place, lang: Lang, minuteOfDay: number) {
  const t = T[lang].w;
  const r = T[lang].rem;
  const kind = greetingKind(minuteOfDay);
  const today = todayOf(w);
  const greeting = kind === "morning" ? r.goodMorning : kind === "day" ? r.goodDay : r.goodEvening;
  const tomorrowIso = new Date(Date.parse(`${today}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10);
  const tomorrow = kind === "evening" ? w.daily.find((d) => d.date === tomorrowIso) : undefined;

  const lines: (string | null)[] = [greeting, "", placeLine(p)];
  if (tomorrow) {
    lines.push(
      `${ICON_EMOJI[tomorrow.icon]} ${t.tomorrowWeather} (${shortDate(tomorrowIso, lang)}): <b>${tC(tomorrow.temperature_max)}</b> — ${esc(condition(lang, tomorrow.icon, tomorrow.condition))}`,
      has(tomorrow.temperature_min) ? `🌡 ${t.min}: ${tC(tomorrow.temperature_min)}` : null,
      has(tomorrow.temperature_max) ? `🌡 ${t.max}: ${tC(tomorrow.temperature_max)}` : null,
      has(tomorrow.humidity) ? `💧 ${t.humidity}: ${tomorrow.humidity}%` : null,
      has(tomorrow.wind_speed) ? `🌬 ${t.wind}: ${tomorrow.wind_speed} ${t.ms}` : null,
      has(tomorrow.precipitation_probability) ? `🌧 ${t.precipChance}: ${tomorrow.precipitation_probability}%` : null,
    );
  } else {
    const c = w.current;
    lines.push(
      `${ICON_EMOJI[c.icon]} ${t.todayWeather}: <b>${tC(c.temperature)}</b> — ${esc(condition(lang, c.icon, c.condition))}`,
      has(c.temperature_min) ? `🌡 ${t.min}: ${tC(c.temperature_min)}` : null,
      has(c.temperature_max) ? `🌡 ${t.max}: ${tC(c.temperature_max)}` : null,
      has(c.humidity) ? `💧 ${t.humidity}: ${c.humidity}%` : null,
      has(c.wind_speed) ? `🌬 ${t.wind}: ${c.wind_speed} ${t.ms}` : null,
      has(c.precipitation_probability) ? `🌧 ${t.precipChance}: ${c.precipitation_probability}%` : null,
      w.astro.sunrise ? `🌅 ${t.sunrise}: ${w.astro.sunrise}` : null,
      w.astro.sunset ? `🌇 ${t.sunset}: ${w.astro.sunset}` : null,
    );
  }
  const updated = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    new Date(w.fetched_at),
  );
  lines.push(w.is_stale ? `\n⚠️ <i>${t.stale}</i>` : null, "", `🕒 ${t.forecastUpdated}: ${updated}`);
  return lines.filter((l) => l !== null).join("\n");
}
