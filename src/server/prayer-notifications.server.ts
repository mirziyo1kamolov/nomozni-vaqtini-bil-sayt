// Due prayer reminders. Each reminder/day pair is claimed before sending so overlapping
// workflow runs cannot deliver the same notification twice.
import { asLang } from "@/lib/bot/i18n";
import { buildPrayerReminder } from "@/lib/bot/prayer-text";
import { PRAYER_KEYS, prayerReminderDue, reminderMatchesChosenPlace, type PrayerData, type PrayerKey } from "@/lib/prayer/types";
import { tashkentNow } from "@/lib/weather/format";
import { supabaseAdmin } from "@/server/supabase.server";
import { LOCATION_COLS, placeOf, type LocationRow } from "./bot-core.server";
import { getLocationPrayer } from "./prayer.server";
import { tg, TelegramError } from "./telegram-api.server";

// A bounded batch keeps one scheduled run inside the worker's runtime budget. Sent rows drop
// out of the next query, so a large backlog continues on the following five-minute run.
const MAX_CANDIDATES = 500;
const MAX_SENDS = 60;
const CATCH_UP_MINUTES = 5;

type DueRow = {
  id: number;
  profile_id: string;
  location_id: number;
  prayer_key: string;
  offset_minutes: number;
  profiles: { telegram_chat_id: number | null; preferred_language: string; bot_blocked: boolean; is_banned: boolean; selected_location_id: number | null } | null;
  locations: LocationRow | null;
};

function isPrayerKey(value: string): value is PrayerKey {
  return (PRAYER_KEYS as readonly string[]).includes(value);
}

async function finish(reminderId: number, day: string, status: string, errorMessage?: string) {
  await supabaseAdmin
    .from("prayer_reminder_logs")
    .update({
      status,
      sent_at: status === "sent" ? new Date().toISOString() : null,
      error_message: errorMessage?.slice(0, 500) ?? null,
    })
    .eq("reminder_id", reminderId)
    .eq("scheduled_for", day);
}

export async function runPrayerNotifications(now = new Date()) {
  const { date: today, hour, minute } = tashkentNow(now);
  const nowTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  const { data, error } = await supabaseAdmin
    .from("prayer_reminders")
    .select(
      `id, profile_id, location_id, prayer_key, offset_minutes, profiles!inner(telegram_chat_id, preferred_language, bot_blocked, is_banned, selected_location_id), locations!inner(${LOCATION_COLS})`,
    )
    .eq("enabled", true)
    .or(`last_sent_on.is.null,last_sent_on.lt.${today}`)
    .order("id")
    .limit(MAX_CANDIDATES);
  if (error) throw new Error(`prayer reminders query: ${error.message}`);
  const candidates = (data ?? []) as unknown as DueRow[];

  // Schedules are shared by everyone in the same location; fetch each location only once.
  const schedules = new Map<number, Promise<PrayerData>>();
  const scheduleFor = (location: LocationRow) => {
    let pending = schedules.get(location.id);
    if (!pending) {
      pending = getLocationPrayer(location, "today");
      schedules.set(location.id, pending);
    }
    return pending;
  };

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const row of candidates) {
    if (sent >= MAX_SENDS) break;
    const profile = row.profiles;
    const location = row.locations;
    // Reminders are sent only for the place the person has chosen now, never for a previous one.
    if (
      !profile?.telegram_chat_id ||
      profile.bot_blocked ||
      profile.is_banned ||
      !location ||
      !isPrayerKey(row.prayer_key) ||
      !reminderMatchesChosenPlace(row.location_id, profile.selected_location_id)
    ) {
      skipped++;
      continue;
    }

    let schedule: PrayerData;
    try {
      schedule = await scheduleFor(location);
    } catch (error) {
      console.error("Prayer schedule for reminder failed", location.id, error instanceof Error ? error.message : error);
      failed++;
      continue;
    }
    if (!prayerReminderDue(schedule.times[row.prayer_key], nowTime, row.offset_minutes, CATCH_UP_MINUTES)) {
      skipped++;
      continue;
    }

    // The unique (reminder_id, scheduled_for) log row is the atomic delivery claim.
    const { error: claimError } = await supabaseAdmin.from("prayer_reminder_logs").insert({
      reminder_id: row.id,
      scheduled_for: today,
      status: "sending",
    });
    if (claimError) {
      if (claimError.code !== "23505") {
        console.error("Prayer reminder claim failed", row.id, claimError.message);
        failed++;
      } else {
        skipped++;
      }
      continue;
    }

    const lang = asLang(profile.preferred_language);
    const place = placeOf(location, lang);
    const placeName = [place.name, place.region].filter(Boolean).join(" · ");
    const text = buildPrayerReminder(schedule, row.prayer_key, lang, row.offset_minutes, placeName);
    try {
      await tg("sendMessage", {
        chat_id: profile.telegram_chat_id,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      });
      await Promise.all([
        finish(row.id, today, "sent"),
        supabaseAdmin.from("prayer_reminders").update({ last_sent_on: today }).eq("id", row.id),
      ]);
      sent++;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (error instanceof TelegramError && (error.status === 403 || /chat not found|user is deactivated/i.test(error.description))) {
        await supabaseAdmin.from("profiles").update({ bot_blocked: true }).eq("id", row.profile_id);
        await finish(row.id, today, "blocked", message);
      } else {
        console.error("Prayer reminder send failed", row.id, message);
        await finish(row.id, today, "error", message);
      }
      failed++;
    }
  }
  return { checked: candidates.length, sent, skipped, failed };
}
