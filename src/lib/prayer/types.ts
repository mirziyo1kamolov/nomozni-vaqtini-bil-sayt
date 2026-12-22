import { z } from "zod";

export const PRAYER_KEYS = ["bomdod", "peshin", "asr", "shom", "xufton"] as const;
export const DISPLAY_PRAYER_KEYS = ["bomdod", "quyosh", "peshin", "asr", "shom", "xufton"] as const;
export type PrayerKey = (typeof PRAYER_KEYS)[number];
export type DisplayPrayerKey = (typeof DISPLAY_PRAYER_KEYS)[number];
export type PrayerPeriod = "today" | "week" | "month";

const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const times = z.object({
  bomdod: time,
  quyosh: time,
  peshin: time,
  asr: time,
  shom: time,
  xufton: time,
});
const current = z.object({ key: z.string(), label: z.string(), start: time, end: time }).nullable();
const next = z.object({ key: z.string(), label: z.string(), time }).nullable();

const apiSchema = z.object({
  meta: z.object({
    region: z.object({ slug: z.string(), name: z.string(), parent: z.string().nullable() }),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    now: time,
    urls: z.object({ canonical: z.string().url() }),
  }),
  today: z.object({ times, current, next }),
  period_table: z.array(z.object({ date: z.string().regex(/^\d{2}\.\d{2}\.\d{4}$/), times })),
});

export type PrayerTimes = z.infer<typeof times>;
export type PrayerDay = { date: string; times: PrayerTimes };
export type PrayerData = {
  regionSlug: string;
  regionName: string;
  date: string;
  now: string;
  times: PrayerTimes;
  current: z.infer<typeof current>;
  next: z.infer<typeof next>;
  days: PrayerDay[];
  sourceUrl: string;
  fetchedAt: string;
  stale: boolean;
};

export function periodDateToIso(value: string): string {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (!match) throw new Error("Namoz sanasi noto‘g‘ri formatda");
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function parsePrayerApi(value: unknown, fetchedAt: string): PrayerData {
  const api = apiSchema.parse(value);
  return {
    regionSlug: api.meta.region.slug,
    regionName: api.meta.region.name,
    date: api.meta.date,
    now: api.meta.now,
    times: api.today.times,
    current: api.today.current,
    next: api.today.next,
    days: api.period_table.length
      ? api.period_table.map((day) => ({ date: periodDateToIso(day.date), times: day.times }))
      : [{ date: api.meta.date, times: api.today.times }],
    sourceUrl: api.meta.urls.canonical,
    fetchedAt,
    stale: false,
  };
}

export function timeToMinute(value: string): number {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error("Noto‘g‘ri vaqt");
  const [hours, minutes] = value.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

/** True only inside the catch-up window after the configured reminder time. */
export function prayerReminderDue(prayerTime: string, nowTime: string, offsetMinutes: number, catchUpMinutes = 5): boolean {
  const difference = timeToMinute(nowTime) - (timeToMinute(prayerTime) - offsetMinutes);
  return difference >= 0 && difference < catchUpMinutes;
}

// A reminder belongs to one place; it may be sent only while that place is still the person's chosen one.
export function reminderMatchesChosenPlace(reminderLocationId: number, chosenLocationId: number | null): boolean {
  return chosenLocationId !== null && reminderLocationId === chosenLocationId;
}
