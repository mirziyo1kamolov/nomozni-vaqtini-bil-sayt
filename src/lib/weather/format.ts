import type { IconKey } from "./types";

export function fmtTemp(t: number | null | undefined, withPlus = true): string {
  if (t === null || t === undefined) return "—";
  const r = Math.round(t);
  return `${withPlus && r > 0 ? "+" : ""}${r}°`;
}

export function fmtValue(v: number | null | undefined, unit: string): string {
  if (v === null || v === undefined) return "—";
  return `${v} ${unit}`;
}

export function fmtDayLength(minutes: number | null | undefined): string {
  if (!minutes) return "—";
  return `${Math.floor(minutes / 60)} soat ${minutes % 60} daqiqa`;
}

export const ICON_EMOJI: Record<IconKey, string> = {
  sun: "☀️",
  moon: "🌙",
  "cloud-sun": "⛅",
  "cloud-moon": "☁️",
  cloud: "☁️",
  clouds: "☁️",
  rain: "🌧",
  drizzle: "🌦",
  snow: "❄️",
  storm: "⛈",
  fog: "🌫",
  wind: "💨",
  unknown: "🌡",
};

export const ICON_LABEL: Record<IconKey, string> = {
  sun: "Ochiq osmon",
  moon: "Ochiq osmon (tun)",
  "cloud-sun": "Qisman bulutli",
  "cloud-moon": "Qisman bulutli (tun)",
  cloud: "Bulutli",
  clouds: "Qalin bulut",
  rain: "Yomg‘ir",
  drizzle: "Shivalab yomg‘ir",
  snow: "Qor",
  storm: "Momaqaldiroq",
  fog: "Tuman",
  wind: "Shamol",
  unknown: "Ma'lumot yo‘q",
};

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const WEEKDAYS = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];

export function tashkentNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tashkent",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

export function uzDateLabel(iso: string): { weekday: string; day: string; short: string } {
  const d = new Date(`${iso}T12:00:00Z`);
  const weekday = WEEKDAYS[d.getUTCDay()] ?? "";
  const day = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return { weekday, day, short: `${d.getUTCDate()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}` };
}

export function fmtUpdated(iso: string): string {
  const d = new Date(iso);
  const t = new Intl.DateTimeFormat("uz-UZ", {
    timeZone: "Asia/Tashkent",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
  const { date } = tashkentNow(d);
  const { day } = uzDateLabel(date);
  return `${day}, ${t}`;
}

export const LOCATION_TYPE_LABEL: Record<string, string> = {
  shahar: "Shahar",
  tuman: "Tuman",
  hudud: "Hudud",
};
