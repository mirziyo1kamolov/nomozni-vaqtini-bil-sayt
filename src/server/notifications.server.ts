// Daily reminder scheduler. Runs every minute (managed HTTP schedule → /api/public/jobs/notifications)
// and sends each due reminder once per Tashkent day, in the user's current language.
import { supabaseAdmin } from "@/server/supabase.server";
import { asLang } from "@/lib/bot/i18n";
import { CATCH_UP_MINUTES, isoWeekday } from "@/lib/bot/reminders";
import { buildReminder } from "@/lib/bot/weather-text";
import { tashkentNow } from "@/lib/weather/format";
import type { WeatherSnapshot } from "@/lib/weather/types";
import { LOCATION_COLS, placeOf, type LocationRow } from "./bot-core.server";
import { tg, TelegramError } from "./telegram-api.server";
import { getLocationWeather } from "./weather.server";

/** Upper bound per run so one invocation stays well inside the runtime's request budget. */
const MAX_PER_RUN = 150;

type DueRow = {
  id: number;
  profile_id: string;
  location_id: number;
  minute_of_day: number;
  profiles: { telegram_chat_id: number | null; preferred_language: string; bot_blocked: boolean; is_banned: boolean } | null;
  locations: LocationRow | null;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function finish(reminderId: number, day: string, status: string, errorMessage?: string) {
  await supabaseAdmin
    .from("reminder_logs")
    .update({ status, sent_at: status === "sent" ? new Date().toISOString() : null, error_message: errorMessage?.slice(0, 500) ?? null })
    .eq("reminder_id", reminderId)
    .eq("scheduled_for", day);
}

export async function runNotifications(now = new Date()) {
  const { date: today, hour, minute: min } = tashkentNow(now);
  const minute = hour * 60 + min;
  const weekday = isoWeekday(today);

  const { data, error } = await supabaseAdmin
    .from("reminders")
    .select(`id, profile_id, location_id, minute_of_day, profiles!inner(telegram_chat_id, preferred_language, bot_blocked, is_banned), locations(${LOCATION_COLS})`)
    .eq("is_active", true)
    .lte("minute_of_day", minute)
    .gte("minute_of_day", Math.max(0, minute - CATCH_UP_MINUTES))
    .contains("selected_days", [weekday])
    .or(`last_sent_on.is.null,last_sent_on.lt.${today}`)
    .order("minute_of_day")
    .limit(MAX_PER_RUN);
  if (error) throw new Error(`reminders query: ${error.message}`);
  const rows = (data ?? []) as unknown as DueRow[];

  const weather = new Map<number, WeatherSnapshot | null>();
  const weatherFor = async (id: number) => {
    if (!weather.has(id)) weather.set(id, (await getLocationWeather(id, "notification")).weather);
    return weather.get(id) ?? null;
  };

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const row of rows) {
    const p = row.profiles;
    if (!p?.telegram_chat_id || p.bot_blocked || p.is_banned) {
      skipped++;
      continue;
    }
    // Claim today's send first: a retried or overlapping run can never deliver it twice.
    const { data: claimed, error: claimError } = await supabaseAdmin.rpc("claim_reminder", { _reminder_id: row.id, _day: today });
    if (claimError) {
      console.error("claim_reminder failed", row.id, claimError.message);
      failed++;
      continue;
    }
    if (!claimed) {
      skipped++;
      continue;
    }

    const lang = asLang(p.preferred_language);
    const w = await weatherFor(row.location_id);
    if (!w) {
      await finish(row.id, today, "no_data");
      skipped++;
      continue;
    }
    const text = buildReminder(w, placeOf(row.locations, lang, w.location_name), lang, row.minute_of_day);
    const body = { chat_id: p.telegram_chat_id, text, parse_mode: "HTML", link_preview_options: { is_disabled: true } };
    try {
      try {
        await tg("sendMessage", body);
      } catch (e) {
        if (!(e instanceof TelegramError) || e.status !== 429) throw e;
        await sleep(Math.min(10, e.retryAfter ?? 2) * 1000);
        await tg("sendMessage", body);
      }
      await finish(row.id, today, "sent");
      sent++;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (e instanceof TelegramError && (e.status === 403 || /chat not found|user is deactivated/i.test(e.description))) {
        await supabaseAdmin.from("profiles").update({ bot_blocked: true }).eq("id", row.profile_id);
        await finish(row.id, today, "blocked", message);
      } else {
        console.error("Reminder send failed", row.id, message);
        await finish(row.id, today, "error", message);
      }
      failed++;
    }
  }
  return { today, minute, candidates: rows.length, sent, skipped, failed };
}
