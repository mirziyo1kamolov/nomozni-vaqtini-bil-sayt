// Shared bot helpers: Telegram types, send/edit wrappers, profiles, admins and conversation state.
import { supabaseAdmin } from "@/server/supabase.server";
import type { Json } from "@/server/supabase.server";
import { asLang, guessLang, T, type Lang } from "@/lib/bot/i18n";
import { mainKeyboard as buildMainKeyboard, rows as buildRows, type Btn as KbBtn } from "@/lib/bot/keyboards";
import { tg, TelegramError } from "./telegram-api.server";

export type TgUser = { id: number; username?: string; first_name?: string; last_name?: string; language_code?: string };
export type TgMessage = {
  message_id: number;
  chat: { id: number; type: string };
  from?: TgUser;
  text?: string;
  caption?: string;
  reply_to_message?: { message_id: number };
  date?: number;
};
export type TgCallback = { id: string; from: TgUser; data?: string; message?: TgMessage };
export type TgUpdate = {
  update_id: number;
  message?: TgMessage;
  edited_message?: TgMessage;
  callback_query?: TgCallback;
  my_chat_member?: { chat: { id: number; type: string }; from: TgUser; new_chat_member: { status: string } };
};

export type Profile = {
  id: string;
  telegram_id: number;
  telegram_chat_id: number | null;
  full_name: string | null;
  username: string | null;
  preferred_language: string;
  language_chosen: boolean;
  selected_location_id: number | null;
  is_banned: boolean;
};

export const PROFILE_COLS =
  "id, telegram_id, telegram_chat_id, full_name, username, preferred_language, language_chosen, selected_location_id, is_banned";

export type Keyboard = Record<string, unknown>;
export type Btn = KbBtn;

/** Supabase relation joins can be inferred as arrays; normalize one-to-one relations. */
export function oneRelation<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

export const langOf = (p: Pick<Profile, "preferred_language">): Lang => asLang(p.preferred_language);

export async function send(chatId: number, text: string, extra: Record<string, unknown> = {}) {
  return tg<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...extra,
  });
}

export async function edit(chatId: number, messageId: number | undefined, text: string, extra: Record<string, unknown> = {}) {
  if (!messageId) {
    await send(chatId, text, extra);
    return;
  }
  try {
    await tg("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      ...extra,
    });
  } catch (e) {
    // "message is not modified" is harmless; anything else falls back to a new message.
    if (!(e instanceof TelegramError) || !e.description.includes("not modified")) await send(chatId, text, extra);
  }
}

export const rows = buildRows;

export function fullName(u: TgUser) {
  return [u.first_name, u.last_name].filter(Boolean).join(" ") || null;
}

export async function ensureProfile(from: TgUser, chatId: number): Promise<Profile> {
  const now = new Date().toISOString();
  // Existing users: one round trip (update + read back). New users fall through to insert.
  const { data: existing } = await supabaseAdmin
    .from("profiles")
    .update({ telegram_chat_id: chatId, username: from.username ?? null, full_name: fullName(from), last_active_at: now, bot_blocked: false })
    .eq("telegram_id", from.id)
    .select(PROFILE_COLS)
    .maybeSingle();
  if (existing) return existing as Profile;
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .upsert(
      {
        telegram_id: from.id,
        telegram_chat_id: chatId,
        username: from.username ?? null,
        full_name: fullName(from),
        preferred_language: guessLang(from.language_code),
        last_active_at: now,
      },
      { onConflict: "telegram_id" },
    )
    .select(PROFILE_COLS)
    .single();
  if (error || !data) throw new Error(`Profile not saved: ${error?.message}`);
  return data as Profile;
}

export async function getProfileByTelegramId(tid: number) {
  const { data } = await supabaseAdmin.from("profiles").select(PROFILE_COLS).eq("telegram_id", tid).maybeSingle();
  return (data as Profile | null) ?? null;
}

// ---------- admins ----------
/** Owner/admin Telegram IDs from the ADMIN_TELEGRAM_IDS environment variable (comma separated). */
export function envAdminIds(): number[] {
  return (process.env["ADMIN_TELEGRAM_IDS"] ?? "")
    .split(/[\s,;]+/)
    .map((x) => Number(x))
    .filter((n) => Number.isSafeInteger(n) && n > 0);
}

/** Admin record: IDs from the environment are owners; others come from the bot_admins table. */
export async function adminRecord(tid: number): Promise<{ telegram_id: number; is_owner: boolean } | null> {
  if (envAdminIds().includes(tid)) return { telegram_id: tid, is_owner: true };
  const { data } = await supabaseAdmin.from("bot_admins").select("telegram_id, is_owner").eq("telegram_id", tid).maybeSingle();
  return data ? { telegram_id: Number(data.telegram_id), is_owner: data.is_owner } : null;
}

export async function isAdmin(tid: number) {
  return !!(await adminRecord(tid));
}

export async function adminIds(): Promise<number[]> {
  const { data } = await supabaseAdmin.from("bot_admins").select("telegram_id");
  return [...new Set([...envAdminIds(), ...(data ?? []).map((a) => Number(a.telegram_id))])];
}

// ---------- conversation state ----------
export type BotState = { state: string; data: Record<string, unknown> };

export async function getState(tid: number): Promise<BotState | null> {
  const { data } = await supabaseAdmin.from("bot_states").select("state, data, updated_at").eq("telegram_id", tid).maybeSingle();
  if (!data) return null;
  // States expire after 30 minutes so a forgotten prompt never hijacks later messages.
  if (Date.now() - new Date(data.updated_at).getTime() > 30 * 60_000) {
    await clearState(tid);
    return null;
  }
  return { state: data.state, data: (data.data ?? {}) as Record<string, unknown> };
}

export async function setState(tid: number, state: string, data: Record<string, unknown> = {}) {
  await supabaseAdmin
    .from("bot_states")
    .upsert({ telegram_id: tid, state, data: data as Json, updated_at: new Date().toISOString() }, { onConflict: "telegram_id" });
}

export async function clearState(tid: number) {
  await supabaseAdmin.from("bot_states").delete().eq("telegram_id", tid);
}

// ---------- keyboards & names ----------
export const mainKeyboard = buildMainKeyboard;

type Named = { name_uz: string; name_ru?: string | null; name_en?: string | null };

/** Region or location name in the user's language (falls back to Uzbek). */
export function nameIn(x: Named | null | undefined, lang: Lang): string | null {
  if (!x) return null;
  return (lang === "ru" ? x.name_ru : lang === "en" ? x.name_en : null) ?? x.name_uz;
}

export const LOCATION_COLS =
  "id, slug, location_type, name_uz, name_ru, name_en, region_id, is_available, weather_location_id, regions(slug, name_uz, name_ru, name_en), near:weather_location_id(name_uz, name_ru, name_en)";
export type LocationRow = Named & {
  id: number;
  slug: string;
  location_type: string;
  region_id: number;
  is_available: boolean;
  weather_location_id: number | null;
  regions: (Named & { slug: string }) | null;
  near: Named | null;
};

// Places change only through admin data updates, so each server instance keeps them for a few minutes.
const PLACES_TTL_MS = 5 * 60_000;
let placesCache: { at: number; rows: Promise<LocationRow[]> } | null = null;

export function allLocations(): Promise<LocationRow[]> {
  if (!placesCache || Date.now() - placesCache.at > PLACES_TTL_MS) {
    const rows = (async () => {
      const { data, error } = await supabaseAdmin.from("locations").select(LOCATION_COLS);
      if (error) throw new Error(`locations: ${error.message}`);
      return (data ?? []) as unknown as LocationRow[];
    })();
    placesCache = { at: Date.now(), rows };
    rows.catch(() => {
      placesCache = null;
    });
  }
  return placesCache.rows;
}

export async function getLocation(id: number): Promise<LocationRow | null> {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return (await allLocations()).find((l) => l.id === id) ?? null;
}

/** "Qarshi · Qashqadaryo viloyati" parts for message headers, plus the nearby-place note. */
export function placeOf(loc: LocationRow | null, lang: Lang, fallback = "") {
  const near = loc?.weather_location_id ? nameIn(loc.near, lang) : null;
  return {
    name: nameIn(loc, lang) ?? fallback,
    region: nameIn(loc?.regions, lang),
    nearby: near ? `${T[lang].w.nearby}: ${near}` : null,
  };
}
