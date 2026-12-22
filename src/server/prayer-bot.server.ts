// Prayer-time screens and per-prayer notification settings for the Telegram bot.
import { PRAYER_KEYS, type PrayerKey, type PrayerPeriod } from "@/lib/prayer/types";
import {
  PRAYER_NAME,
  PRAYER_UI,
  buildPrayerPeriod,
  buildPrayerToday,
  prayerOffsetLabel,
  prayerPeriodPages,
  prayerSettingsSummary,
} from "@/lib/bot/prayer-text";
import { esc } from "@/lib/bot/weather-text";
import { rows, type Btn } from "@/lib/bot/keyboards";
import { supabaseAdmin } from "@/server/supabase.server";
import { edit, getLocation, langOf, placeOf, type LocationRow, type Profile, type TgCallback } from "./bot-core.server";
import { getLocationPrayer, PrayerSourceError } from "./prayer.server";

const OFFSETS = [0, 5, 10, 15, 20, 30] as const;

type PrayerReminderRow = {
  prayer_key: string;
  enabled: boolean;
  offset_minutes: number;
};

type PrayerSetting = { enabled: boolean; offsetMinutes: number };
type PrayerSettings = Record<PrayerKey, PrayerSetting>;

function isPrayerKey(value: string): value is PrayerKey {
  return (PRAYER_KEYS as readonly string[]).includes(value);
}

function emptySettings(): PrayerSettings {
  return {
    bomdod: { enabled: false, offsetMinutes: 0 },
    peshin: { enabled: false, offsetMinutes: 0 },
    asr: { enabled: false, offsetMinutes: 0 },
    shom: { enabled: false, offsetMinutes: 0 },
    xufton: { enabled: false, offsetMinutes: 0 },
  };
}

function displayPlace(location: LocationRow, profile: Profile): string {
  const lang = langOf(profile);
  const place = placeOf(location, lang);
  return [place.name, place.region].filter(Boolean).join(" · ");
}

async function selectedLocation(chatId: number, profile: Profile): Promise<LocationRow | null> {
  if (!profile.selected_location_id) {
    const lang = langOf(profile);
    await edit(chatId, undefined, T_NO_LOCATION[lang], {
      reply_markup: { inline_keyboard: [[{ text: PRAYER_UI[lang].change, callback_data: "regs" }]] },
    });
    return null;
  }
  const location = await getLocation(profile.selected_location_id);
  if (!location) {
    const lang = langOf(profile);
    await edit(chatId, undefined, T_NO_LOCATION[lang], {
      reply_markup: { inline_keyboard: [[{ text: PRAYER_UI[lang].change, callback_data: "regs" }]] },
    });
    return null;
  }
  return location;
}

const T_NO_LOCATION = {
  uz: "📍 Namoz vaqtlarini ko‘rsatish uchun avval hududingizni tanlang.",
  ru: "📍 Сначала выберите район, чтобы увидеть время намаза.",
  en: "📍 Choose your location first to see prayer times.",
} as const;

async function readSettings(profileId: string, locationId: number): Promise<PrayerSettings> {
  const settings = emptySettings();
  const { data, error } = await supabaseAdmin
    .from("prayer_reminders")
    .select("prayer_key, enabled, offset_minutes")
    .eq("profile_id", profileId)
    .eq("location_id", locationId);
  if (error) throw new Error(`prayer_reminders: ${error.message}`);
  for (const row of (data ?? []) as PrayerReminderRow[]) {
    if (!isPrayerKey(row.prayer_key)) continue;
    settings[row.prayer_key] = {
      enabled: row.enabled,
      offsetMinutes: OFFSETS.includes(row.offset_minutes as (typeof OFFSETS)[number]) ? row.offset_minutes : 0,
    };
  }
  return settings;
}

function periodKeyboard(profile: Profile, locationId: number, period: PrayerPeriod, page: number, pages: number) {
  const lang = langOf(profile);
  const ui = PRAYER_UI[lang];
  const keyboard: Btn[][] = [
    [
      { text: `${period === "today" ? "• " : ""}${ui.today}`, callback_data: "pt:t:today:0" },
      { text: `${period === "week" ? "• " : ""}${ui.week}`, callback_data: "pt:t:week:0" },
      { text: `${period === "month" ? "• " : ""}${ui.month}`, callback_data: "pt:t:month:0" },
    ],
  ];
  if (period !== "today" && pages > 1) {
    const safePage = Math.min(Math.max(0, page), pages - 1);
    const navigation: Btn[] = [];
    if (safePage > 0) navigation.push({ text: "⬅️", callback_data: `pt:t:${period}:${safePage - 1}` });
    navigation.push({ text: `${safePage + 1}/${pages}`, callback_data: "noop" });
    if (safePage < pages - 1) navigation.push({ text: "➡️", callback_data: `pt:t:${period}:${safePage + 1}` });
    keyboard.push(navigation);
  }
  keyboard.push([
    { text: ui.refresh, callback_data: `pt:t:${period}:${page}` },
    { text: "🔔 Eslatmalar", callback_data: "pt:s" },
  ]);
  keyboard.push([
    { text: ui.weather, callback_data: `wx:${locationId}` },
    { text: ui.change, callback_data: "regs" },
  ]);
  return { inline_keyboard: keyboard };
}

export async function showPrayerTimes(
  chatId: number,
  profile: Profile,
  period: PrayerPeriod = "today",
  page = 0,
  messageId?: number,
) {
  const location = await selectedLocation(chatId, profile);
  if (!location) return;
  const lang = langOf(profile);
  const ui = PRAYER_UI[lang];
  try {
    const data = await getLocationPrayer(location, period);
    const place = displayPlace(location, profile);
    const text = period === "today" ? buildPrayerToday(data, lang, place) : buildPrayerPeriod(data, lang, period, place, page);
    await edit(chatId, messageId, text, {
      reply_markup: periodKeyboard(profile, location.id, period, page, prayerPeriodPages(data)),
    });
  } catch (error) {
    console.error("Prayer schedule failed", error instanceof Error ? error.message : error);
    const message = error instanceof PrayerSourceError && error.status === 404 ? ui.unavailable : ui.error;
    await edit(chatId, messageId, `⚠️ ${message}`, {
      reply_markup: {
        inline_keyboard: [
          [{ text: ui.refresh, callback_data: `pt:t:${period}:${page}` }],
          [{ text: ui.change, callback_data: "regs" }],
        ],
      },
    });
  }
}

export async function showPrayerSettings(chatId: number, profile: Profile, messageId?: number) {
  const location = await selectedLocation(chatId, profile);
  if (!location) return;
  const lang = langOf(profile);
  const ui = PRAYER_UI[lang];
  try {
    const [data, settings] = await Promise.all([getLocationPrayer(location, "today"), readSettings(profile.id, location.id)]);
    const enabled = Object.fromEntries(PRAYER_KEYS.map((key) => [key, settings[key].enabled])) as Record<PrayerKey, boolean>;
    const keyboard: Btn[][] = PRAYER_KEYS.map((key) => [
      {
        text: `${settings[key].enabled ? "✅" : "◽️"} ${PRAYER_NAME[lang][key]} · ${data.times[key]}`,
        callback_data: `pt:toggle:${key}`,
      },
      { text: prayerOffsetLabel(lang, settings[key].offsetMinutes), callback_data: `pt:o:${key}` },
    ]);
    keyboard.push([
      { text: ui.enableAll, callback_data: "pt:all:on" },
      { text: ui.disableAll, callback_data: "pt:all:off" },
    ]);
    keyboard.push([{ text: ui.backTimes, callback_data: "pt:t:today:0" }]);
    await edit(
      chatId,
      messageId,
      [
        `🔔 <b>${ui.settingsTitle}</b>`,
        `📍 <b>${esc(displayPlace(location, profile))}</b>`,
        "",
        prayerSettingsSummary(data, enabled, lang),
        "",
        `<i>${ui.settingsHint}</i>`,
      ].join("\n"),
      { reply_markup: { inline_keyboard: keyboard } },
    );
  } catch (error) {
    console.error("Prayer settings failed", error instanceof Error ? error.message : error);
    await edit(chatId, messageId, `⚠️ ${ui.error}`, {
      reply_markup: { inline_keyboard: [[{ text: ui.backTimes, callback_data: "pt:t:today:0" }]] },
    });
  }
}

async function showOffsetPicker(chatId: number, profile: Profile, key: PrayerKey, messageId?: number) {
  const location = await selectedLocation(chatId, profile);
  if (!location) return;
  const lang = langOf(profile);
  const ui = PRAYER_UI[lang];
  const [data, settings] = await Promise.all([getLocationPrayer(location, "today"), readSettings(profile.id, location.id)]);
  const buttons = OFFSETS.map((minutes) => ({
    text: `${settings[key].offsetMinutes === minutes ? "• " : ""}${prayerOffsetLabel(lang, minutes)}`,
    callback_data: `pt:set:${key}:${minutes}`,
  }));
  await edit(
    chatId,
    messageId,
    [
      `⏱ <b>${ui.offsetTitle}</b>`,
      "",
      `${PRAYER_NAME[lang][key]}: <b><code>${data.times[key]}</code></b>`,
      `<i>${ui.settingsHint}</i>`,
    ].join("\n"),
    {
      reply_markup: {
        inline_keyboard: [...rows(buttons, 3), [{ text: T_BACK[lang], callback_data: "pt:s" }]],
      },
    },
  );
}

const T_BACK = { uz: "⬅️ Eslatmalar", ru: "⬅️ Напоминания", en: "⬅️ Reminders" } as const;

async function saveSetting(profile: Profile, locationId: number, key: PrayerKey, value: { enabled?: boolean; offsetMinutes?: number }) {
  const settings = await readSettings(profile.id, locationId);
  const current = settings[key];
  const { error } = await supabaseAdmin.from("prayer_reminders").upsert(
    {
      profile_id: profile.id,
      location_id: locationId,
      prayer_key: key,
      enabled: value.enabled ?? current.enabled,
      offset_minutes: value.offsetMinutes ?? current.offsetMinutes,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "profile_id,location_id,prayer_key" },
  );
  if (error) throw new Error(`prayer reminder save: ${error.message}`);
}

// When a person changes their place, their prayer reminder choices follow them to the new place.
export async function movePrayerReminders(profileId: string, fromLocationId: number, toLocationId: number) {
  if (fromLocationId === toLocationId) return;
  const { error } = await supabaseAdmin
    .from("prayer_reminders")
    .update({ location_id: toLocationId, updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .eq("location_id", fromLocationId);
  // The notification job never sends for a non-chosen place, so a failed move cannot cause a wrong reminder.
  if (error) console.error("Prayer reminders move failed", error.message);
}

export async function handlePrayerCallback(cb: TgCallback, profile: Profile, chatId: number, messageId?: number): Promise<string | undefined> {
  const [, action = "", first = "", second = ""] = (cb.data ?? "").split(":");
  const lang = langOf(profile);
  const ui = PRAYER_UI[lang];

  if (action === "t") {
    const period: PrayerPeriod = first === "week" || first === "month" ? first : "today";
    const page = Math.max(0, Number.parseInt(second, 10) || 0);
    await showPrayerTimes(chatId, profile, period, page, messageId);
    return;
  }
  if (action === "s") {
    await showPrayerSettings(chatId, profile, messageId);
    return;
  }

  const location = await selectedLocation(chatId, profile);
  if (!location) return;

  if (action === "toggle" && isPrayerKey(first)) {
    const settings = await readSettings(profile.id, location.id);
    const enabled = !settings[first].enabled;
    await saveSetting(profile, location.id, first, { enabled });
    await showPrayerSettings(chatId, profile, messageId);
    return `${enabled ? "✅" : "🔕"} ${PRAYER_NAME[lang][first]} · ${enabled ? ui.enabled : ui.disabled}`;
  }
  if (action === "o" && isPrayerKey(first)) {
    await showOffsetPicker(chatId, profile, first, messageId);
    return;
  }
  if (action === "set" && isPrayerKey(first)) {
    const offsetMinutes = Number(second);
    if (!OFFSETS.includes(offsetMinutes as (typeof OFFSETS)[number])) return ui.error;
    await saveSetting(profile, location.id, first, { offsetMinutes });
    await showPrayerSettings(chatId, profile, messageId);
    return `✅ ${ui.saved}`;
  }
  if (action === "all" && (first === "on" || first === "off")) {
    const enabled = first === "on";
    if (enabled) {
      const settings = await readSettings(profile.id, location.id);
      const { error } = await supabaseAdmin.from("prayer_reminders").upsert(
        PRAYER_KEYS.map((key) => ({
          profile_id: profile.id,
          location_id: location.id,
          prayer_key: key,
          enabled: true,
          offset_minutes: settings[key].offsetMinutes,
          updated_at: new Date().toISOString(),
        })),
        { onConflict: "profile_id,location_id,prayer_key" },
      );
      if (error) throw new Error(`prayer reminders enable: ${error.message}`);
    } else {
      const { error } = await supabaseAdmin
        .from("prayer_reminders")
        .update({ enabled: false, updated_at: new Date().toISOString() })
        .eq("profile_id", profile.id)
        .eq("location_id", location.id);
      if (error) throw new Error(`prayer reminders disable: ${error.message}`);
    }
    await showPrayerSettings(chatId, profile, messageId);
    return `✅ ${ui.saved}`;
  }
  return ui.error;
}
