// Pure reminder rules: time parsing, repeat days, the wizard draft carried in callback data,
// and which reminders are due. No server imports, so all of it is unit-tested.
import { T, type Lang, type RepeatType } from "./i18n";

export const MAX_REMINDERS = 5;
export const DEFAULT_MORNING = 7 * 60;
export const DEFAULT_EVENING = 20 * 60;
/** How late (minutes) a reminder may still go out if a scheduler run was missed. */
export const CATCH_UP_MINUTES = 60;

/** Days as a bitmask: bit 0 = Monday … bit 6 = Sunday (ISO weekday - 1). */
export const ALL_DAYS = 0b1111111;
export const WEEKDAYS = 0b0011111;
export const WEEKENDS = 0b1100000;

/** Parses "7:30", "07:30" or "07.30" into minutes after midnight; null when not a real time. */
export function parseTime(input: string): number | null {
  const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(input);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function fmtMinute(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function daysToMask(days: number[]): number {
  return days.reduce((mask, d) => (d >= 1 && d <= 7 ? mask | (1 << (d - 1)) : mask), 0);
}

export function maskToDays(mask: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 7; d++) if (mask & (1 << (d - 1))) out.push(d);
  return out;
}

export function repeatTypeOf(mask: number): RepeatType {
  if (mask === ALL_DAYS) return "daily";
  if (mask === WEEKDAYS) return "weekdays";
  if (mask === WEEKENDS) return "weekends";
  return "custom";
}

export function repeatLabel(mask: number, lang: Lang): string {
  const type = repeatTypeOf(mask);
  if (type !== "custom") return T[lang].rem.repeatLabel[type];
  return maskToDays(mask)
    .map((d) => T[lang].rem.weekdayShort[d - 1])
    .join(", ");
}

/** ISO weekday (1 = Monday … 7 = Sunday) of an ISO date. */
export function isoWeekday(isoDate: string): number {
  const d = new Date(`${isoDate}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Morning greeting before noon, afternoon until 17:00, evening after (evening sends tomorrow). */
export function greetingKind(minuteOfDay: number): "morning" | "day" | "evening" {
  if (minuteOfDay < 12 * 60) return "morning";
  if (minuteOfDay < 17 * 60) return "day";
  return "evening";
}

/**
 * Whether a reminder should be sent now. A reminder fires once per Tashkent day, on its chosen
 * weekdays, from its time up to CATCH_UP_MINUTES later (so a missed scheduler run still delivers).
 */
export function isDue(
  r: { minute_of_day: number; selected_days: number[]; is_active: boolean; last_sent_on: string | null },
  now: { date: string; minute: number },
): boolean {
  if (!r.is_active) return false;
  if (r.last_sent_on && r.last_sent_on >= now.date) return false;
  if (!r.selected_days.includes(isoWeekday(now.date))) return false;
  return r.minute_of_day <= now.minute && r.minute_of_day >= now.minute - CATCH_UP_MINUTES;
}

/**
 * When a reminder is created or changed after its time has already passed today, mark today as
 * done so it starts tomorrow instead of firing immediately.
 */
export function initialLastSent(minuteOfDay: number, now: { date: string; minute: number }): string | null {
  return minuteOfDay <= now.minute ? now.date : null;
}

// ---------- wizard draft (carried inside callback data, max 64 bytes) ----------
export type Draft = { loc: number; min: number; mask: number; edit: number };
export const EMPTY_DRAFT: Draft = { loc: 0, min: -1, mask: 0, edit: 0 };

export function encodeDraft(d: Draft): string {
  return `${d.loc}.${d.min}.${d.mask}.${d.edit}`;
}

export function decodeDraft(s: string | undefined): Draft {
  const parts = (s ?? "").split(".");
  if (parts.length !== 4) return { ...EMPTY_DRAFT };
  const [loc, min, mask, edit] = parts.map((p) => Number(p));
  const ok = (n: number | undefined, lo: number, hi: number) => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;
  return {
    loc: ok(loc, 0, 1_000_000) ? (loc as number) : 0,
    min: ok(min, -1, 1439) ? (min as number) : -1,
    mask: ok(mask, 0, ALL_DAYS) ? (mask as number) : 0,
    edit: ok(edit, 0, Number.MAX_SAFE_INTEGER) ? (edit as number) : 0,
  };
}

export type DraftStep = "place" | "time" | "days" | "summary";

/** The next screen of the wizard: the first missing piece, or the summary when complete. */
export function nextStep(d: Draft): DraftStep {
  if (!d.loc) return "place";
  if (d.min < 0) return "time";
  if (!d.mask) return "days";
  return "summary";
}

/** Callback data in the reminder wizard: "rm:<action>:<arg>:<draft>". */
export function rmCb(action: string, arg: string | number, d: Draft): string {
  return `rm:${action}:${arg}:${encodeDraft(d)}`;
}
