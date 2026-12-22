// Ob-Havo Yordamchisi Telegram bot: language choice, 5-button main menu, location picker,
// weather and forecast views, messages to the admin. Reminders live in reminders.server.ts,
// admin actions in admin.server.ts.
import { supabaseAdmin } from "@/server/supabase.server";
import { asLang, LANG_LABEL, langFromLabel, menuAction, T, WELCOME_PICK, type Lang } from "@/lib/bot/i18n";
import { districtKeyboard, languageKeyboard, regionKeyboard, type Btn } from "@/lib/bot/keyboards";
import { buildCurrent, buildDaily, buildHourly, esc, hourlyPages } from "@/lib/bot/weather-text";
import { deliverToUser, handleAdminCallback, handleAdminState, isAdminState, showAdminPanel } from "./admin.server";
import {
  adminIds,
  clearState,
  edit,
  ensureProfile,
  getLocation,
  getState,
  isAdmin,
  langOf,
  mainKeyboard,
  nameIn,
  oneRelation,
  placeOf,
  PROFILE_COLS,
  send,
  setState,
  type Profile,
  type TgCallback,
  type TgMessage,
  type TgUpdate,
} from "./bot-core.server";
import { getRegion, listDistricts, listRegions } from "./places.server";
import { handleReminderCallback, handleReminderTimeText, showReminderHome } from "./reminders.server";
import { handlePrayerCallback, movePrayerReminders, showPrayerSettings, showPrayerTimes } from "./prayer-bot.server";
import { tg } from "./telegram-api.server";
import { getLocationWeather } from "./weather.server";

// ---------- language ----------
async function showLanguagePicker(chatId: number, lang: Lang | null) {
  await send(chatId, lang ? T[lang].chooseLanguage : WELCOME_PICK, { reply_markup: languageKeyboard() });
}

async function setLanguage(chatId: number, profile: Profile, lang: Lang, admin: boolean, firstName: string) {
  const firstTime = !profile.language_chosen;
  const { data } = await supabaseAdmin
    .from("profiles")
    .update({ preferred_language: lang, language_chosen: true })
    .eq("id", profile.id)
    .select(PROFILE_COLS)
    .single();
  const updated = (data as Profile | null) ?? { ...profile, preferred_language: lang, language_chosen: true };
  if (firstTime) {
    await send(chatId, T[lang].languageSaved);
    await greet(chatId, updated, firstName, admin);
  } else {
    await send(chatId, T[lang].languageSaved, { reply_markup: mainKeyboard(lang, admin) });
  }
}

// ---------- location picker (main location) ----------
async function showRegions(chatId: number, profile: Profile, messageId?: number) {
  const lang = langOf(profile);
  const [regions, current] = await Promise.all([
    listRegions(),
    profile.selected_location_id ? getLocation(profile.selected_location_id) : Promise.resolve(null),
  ]);
  const top: Btn[][] = current ? [[{ text: T[lang].currentPlaceBtn(nameIn(current, lang) ?? ""), callback_data: `wx:${current.id}` }]] : [];
  await edit(chatId, messageId, T[lang].chooseRegion, {
    reply_markup: regionKeyboard(lang, regions, (id) => `region:${id}:0`, "x", top),
  });
}

async function showDistricts(chatId: number, lang: Lang, regionId: number, page: number, messageId?: number) {
  const [region, places] = await Promise.all([getRegion(regionId), listDistricts(regionId, lang)]);
  if (!region) return T[lang].notFound;
  const text = places.length ? T[lang].chooseDistrict(esc(nameIn(region, lang))) : `🗺 <b>${esc(nameIn(region, lang))}</b>\n\n${T[lang].unavailable}`;
  await edit(chatId, messageId, text, {
    reply_markup: districtKeyboard(lang, places, page, {
      place: (id) => `district:${id}`,
      page: (p) => `region:${regionId}:${p}`,
      back: "regs",
      cancel: "x",
    }),
  });
  return undefined;
}

// ---------- weather & forecast ----------
type View = { kind: "now" } | { kind: "daily" } | { kind: "hourly"; page: number };

function weatherButtons(locId: number, view: View, lang: Lang, pages: number) {
  const b = T[lang].btn;
  const kb: Btn[][] = [];
  if (view.kind === "hourly" && pages > 1) {
    const nav: Btn[] = [];
    if (view.page > 0) nav.push({ text: "⬅️", callback_data: `fc:hourly:${locId}:${view.page - 1}` });
    nav.push({ text: `${view.page + 1}/${pages}`, callback_data: "noop" });
    if (view.page < pages - 1) nav.push({ text: "➡️", callback_data: `fc:hourly:${locId}:${view.page + 1}` });
    kb.push(nav);
  }
  const switcher: Btn[] = [];
  if (view.kind !== "now") switcher.push({ text: b.current, callback_data: `wx:${locId}` });
  if (view.kind !== "daily") switcher.push({ text: b.daily, callback_data: `fc:daily:${locId}` });
  if (view.kind !== "hourly") switcher.push({ text: b.hourly, callback_data: `fc:hourly:${locId}:0` });
  kb.push(switcher);
  const refresh = view.kind === "now" ? `wx:${locId}` : view.kind === "daily" ? `fc:daily:${locId}` : `fc:hourly:${locId}:${view.page}`;
  kb.push([
    { text: b.refresh, callback_data: refresh },
    { text: b.changePlace, callback_data: "regs" },
  ]);
  return { inline_keyboard: kb };
}

async function showWeather(chatId: number, lang: Lang, locationId: number, view: View, messageId?: number) {
  const t = T[lang];
  const typing = messageId ? null : tg("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => undefined);
  const [loc, result] = await Promise.all([getLocation(locationId), getLocationWeather(locationId, "telegram"), typing]);
  if (!result.weather) {
    const msg = result.status === "unavailable" ? t.unavailable : result.status === "not_found" ? t.notFound : t.sourceError;
    await edit(chatId, messageId, `⚠️ ${msg}`, {
      reply_markup: { inline_keyboard: [[{ text: t.btn.refresh, callback_data: `wx:${locationId}` }, { text: t.btn.changePlace, callback_data: "regs" }]] },
    });
    return;
  }
  const w = result.weather;
  const place = placeOf(loc, lang, w.location_name);
  const text = view.kind === "now" ? buildCurrent(w, place, lang) : view.kind === "daily" ? buildDaily(w, place, lang) : buildHourly(w, place, lang, view.page);
  await edit(chatId, messageId, text, { reply_markup: weatherButtons(locationId, view, lang, hourlyPages(w)) });
}

async function needLocation(chatId: number, profile: Profile) {
  const lang = langOf(profile);
  await send(chatId, T[lang].noLocation);
  await showRegions(chatId, profile);
}

async function showForecastMenu(chatId: number, profile: Profile) {
  const lang = langOf(profile);
  if (!profile.selected_location_id) return needLocation(chatId, profile);
  const f = T[lang].forecast;
  const loc = await getLocation(profile.selected_location_id);
  const place = placeOf(loc, lang);
  await send(chatId, `${f.prompt}\n\n📍 <b>${esc(place.name)}</b>${place.region ? ` · ${esc(place.region)}` : ""}`, {
    reply_markup: {
      inline_keyboard: [
        [{ text: f.daily, callback_data: `fc:daily:${profile.selected_location_id}` }],
        [{ text: f.hourly, callback_data: `fc:hourly:${profile.selected_location_id}:0` }],
        [{ text: T[lang].cancel, callback_data: "x" }],
      ],
    },
  });
}

// ---------- messages to the admin ----------
const fmtStamp = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tashkent",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);

async function forwardToAdmins(msg: TgMessage, profile: Profile) {
  const from = msg.from!;
  const lang = langOf(profile);
  const text = (msg.text ?? msg.caption ?? "").trim();
  const { data: saved } = await supabaseAdmin
    .from("support_messages")
    .insert({ profile_id: profile.id, telegram_id: from.id, text: (text || "[media]").slice(0, 4000), language: lang })
    .select("id")
    .single();
  const card = [
    "📨 <b>Yangi murojaat</b>",
    "",
    `👤 Ism: <b>${esc(profile.full_name ?? "—")}</b>`,
    `🔗 Username: ${profile.username ? `@${esc(profile.username)}` : "—"}`,
    `🆔 ID: <code>${from.id}</code>`,
    `🌐 Til: ${LANG_LABEL[lang]}`,
    `🕒 Vaqt: ${fmtStamp(new Date(msg.date ? msg.date * 1000 : Date.now()))}`,
    "",
    msg.text ? `💬 <b>Xabar:</b>\n${esc(text.slice(0, 3500))}` : "💬 <b>Xabar:</b> pastda 👇",
    "",
    "<i>↩️ Javob berish uchun shu xabarga reply qiling.</i>",
  ].join("\n");
  const reply_markup = {
    inline_keyboard: [
      [
        { text: "↩️ Javob berish", callback_data: `a:reply:${from.id}` },
        { text: "👤 Profil", callback_data: `a:u:${from.id}` },
      ],
    ],
  };
  const links: { admin_chat_id: number; admin_message_id: number; user_telegram_id: number; support_message_id: string | null }[] = [];
  for (const adminId of await adminIds()) {
    try {
      const m = await send(adminId, card, { reply_markup });
      links.push({ admin_chat_id: adminId, admin_message_id: m.message_id, user_telegram_id: from.id, support_message_id: saved?.id ?? null });
      if (!msg.text) {
        const copy = await tg<{ message_id: number }>("copyMessage", { chat_id: adminId, from_chat_id: msg.chat.id, message_id: msg.message_id });
        links.push({ admin_chat_id: adminId, admin_message_id: copy.message_id, user_telegram_id: from.id, support_message_id: saved?.id ?? null });
      }
    } catch (e) {
      console.error("Forward to admin failed", adminId, e instanceof Error ? e.message : e);
    }
  }
  if (links.length) await supabaseAdmin.from("support_links").upsert(links, { onConflict: "admin_chat_id,admin_message_id" });
}

/** An admin replied (Telegram "reply") to a forwarded user message → send the answer to that user. */
async function routeAdminReply(msg: TgMessage): Promise<boolean> {
  const replyTo = msg.reply_to_message?.message_id;
  if (!replyTo) return false;
  const { data: link } = await supabaseAdmin
    .from("support_links")
    .select("user_telegram_id")
    .eq("admin_chat_id", msg.chat.id)
    .eq("admin_message_id", replyTo)
    .maybeSingle();
  if (!link) return false;
  await deliverToUser(msg.chat.id, msg, Number(link.user_telegram_id), true);
  return true;
}

// ---------- entry points ----------
async function greet(chatId: number, profile: Profile, firstName: string, admin: boolean) {
  const lang = langOf(profile);
  await send(chatId, T[lang].welcome(esc(firstName || profile.full_name || "")), { reply_markup: mainKeyboard(lang, admin) });
  if (profile.selected_location_id) await showPrayerTimes(chatId, profile, "today");
  else await showRegions(chatId, profile);
}

async function handleMessage(msg: TgMessage) {
  const chatId = msg.chat.id;
  const from = msg.from;
  if (!from || msg.chat.type !== "private") return;
  const text = (msg.text ?? "").trim();
  // Profile, admin rights and any pending prompt are read together (one round trip).
  const [profile, admin, state] = await Promise.all([ensureProfile(from, chatId), isAdmin(from.id), getState(from.id)]);
  const lang = langOf(profile);
  const t = T[lang];

  if (profile.is_banned && !admin) {
    await send(chatId, t.banned, { reply_markup: { remove_keyboard: true } });
    return;
  }

  const cmd = (text.split(/[\s@]/)[0] ?? "").toLowerCase();

  // Language buttons work at any moment (first start and "change language").
  const pickedLang = msg.text && !text.startsWith("/") ? langFromLabel(text) : null;
  if (pickedLang && text.length <= 20) {
    if (state) await clearState(from.id);
    return setLanguage(chatId, profile, pickedLang, admin, from.first_name ?? "");
  }

  // An admin answering a forwarded user message with Telegram's "reply".
  if (admin && (await routeAdminReply(msg))) return;

  if (cmd === "/start") {
    if (state) await clearState(from.id);
    if (!profile.language_chosen) return showLanguagePicker(chatId, null);
    return greet(chatId, profile, from.first_name ?? "", admin);
  }
  if (!profile.language_chosen) return showLanguagePicker(chatId, null);

  if (cmd === "/cancel") {
    if (state) await clearState(from.id);
    return send(chatId, t.cancelled, { reply_markup: mainKeyboard(lang, admin) });
  }

  const action = menuAction(text);

  // A pending prompt (admin action, message to admin, typed reminder time) consumes this message.
  if (state && !action && !text.startsWith("/")) {
    if (admin && isAdminState(state.state)) return handleAdminState(msg, state, profile);
    if (state.state === "support") {
      await clearState(from.id);
      await forwardToAdmins(msg, profile);
      return send(chatId, t.support.sent, { reply_markup: mainKeyboard(lang, admin) });
    }
    if (state.state === "rem_time") return handleReminderTimeText(msg, profile, state);
  }
  if (state) await clearState(from.id);

  if (cmd === "/location" || action === "location") return showRegions(chatId, profile);
  if (cmd === "/prayer" || cmd === "/namoz" || action === "prayer") return showPrayerTimes(chatId, profile, "today");
  if (cmd === "/prayer_reminders" || action === "prayerReminder") return showPrayerSettings(chatId, profile);
  if (cmd === "/reminders" || cmd === "/notifications" || action === "reminder") return showReminderHome(chatId, profile);
  if (cmd === "/forecast" || action === "forecast") return showForecastMenu(chatId, profile);
  if (cmd === "/weather") {
    if (!profile.selected_location_id) return needLocation(chatId, profile);
    return showWeather(chatId, lang, profile.selected_location_id, { kind: "now" });
  }
  if (cmd === "/hourly") {
    if (!profile.selected_location_id) return needLocation(chatId, profile);
    return showWeather(chatId, lang, profile.selected_location_id, { kind: "hourly", page: 0 });
  }
  if (cmd === "/language" || action === "language") return showLanguagePicker(chatId, lang);
  if (cmd === "/help") return send(chatId, t.help, { reply_markup: mainKeyboard(lang, admin) });
  if (cmd === "/support" || action === "support") {
    await setState(from.id, "support");
    return send(chatId, t.support.prompt, {
      reply_markup: { inline_keyboard: [[{ text: t.support.cancel, callback_data: "sup:cancel" }]] },
    });
  }
  if (cmd === "/admin" || action === "admin") {
    if (admin) return showAdminPanel(chatId);
    return send(chatId, t.fallback, { reply_markup: mainKeyboard(lang, false) });
  }

  // Free text: look the place up by name in any language.
  if (text.length >= 2 && !text.startsWith("/")) {
    const q = text.replace(/[%_,()*\\]/g, "").replace(/['ʻ’`‘ʼ]/g, "_");
    const { data: matches } = await supabaseAdmin
      .from("locations")
      .select("id, name_uz, name_ru, name_en, regions(name_uz, name_ru, name_en)")
      .eq("is_available", true)
      .or(`name_uz.ilike.%${q}%,name_en.ilike.%${q}%,name_ru.ilike.%${q}%,slug.ilike.%${q}%`)
      .limit(8);
    if (matches && matches.length) {
      return send(chatId, t.found, {
        reply_markup: {
          inline_keyboard: matches.map((m) => [
            { text: `${nameIn(m, lang)} · ${nameIn(oneRelation(m.regions), lang) ?? ""}`, callback_data: `district:${m.id}` },
          ]),
        },
      });
    }
  }
  return send(chatId, t.fallback, { reply_markup: mainKeyboard(lang, admin) });
}

async function handleCallback(cb: TgCallback) {
  const chatId = cb.message?.chat.id;
  const messageId = cb.message?.message_id;
  const data = cb.data ?? "";
  if (!chatId) {
    await tg("answerCallbackQuery", { callback_query_id: cb.id }).catch(() => undefined);
    return;
  }
  let toast: string | undefined;
  let lang: Lang = "uz";
  // Navigation buttons need no popup text: stop the button spinner right away, in parallel with the work.
  const early = /^(wx:|fc:|pt:|regs$|region:|noop$|x$|sup:cancel$)/.test(data)
    ? tg("answerCallbackQuery", { callback_query_id: cb.id }).catch(() => undefined)
    : null;

  try {
    if (data.startsWith("a:")) {
      if (await isAdmin(cb.from.id)) toast = await handleAdminCallback(cb, chatId, messageId);
      else toast = "⛔";
      return;
    }

    const [profile, admin] = await Promise.all([ensureProfile(cb.from, chatId), isAdmin(cb.from.id)]);
    lang = langOf(profile);
    const t = T[lang];
    if (profile.is_banned && !admin) {
      toast = t.banned;
      return;
    }

    if (data === "noop") return;
    if (data.startsWith("lang:")) {
      // Inline language buttons from older messages.
      await setLanguage(chatId, profile, asLang(data.slice(5)), admin, cb.from.first_name ?? "");
      return;
    }
    if (data.startsWith("pt:")) {
      toast = await handlePrayerCallback(cb, profile, chatId, messageId);
      return;
    }
    if (data.startsWith("rm:")) {
      toast = await handleReminderCallback(cb, profile, chatId, messageId);
      return;
    }
    if (data === "x") {
      await edit(chatId, messageId, t.cancelled);
      return;
    }
    if (data === "sup:cancel") {
      await clearState(cb.from.id);
      await edit(chatId, messageId, t.support.cancelled);
      return;
    }
    if (data === "regs") {
      await showRegions(chatId, profile, messageId);
      return;
    }
    if (data.startsWith("region:")) {
      const [, rid, page] = data.split(":");
      toast = await showDistricts(chatId, lang, Number(rid), Number(page) || 0, messageId);
      return;
    }
    if (data.startsWith("district:")) {
      const loc = await getLocation(Number(data.slice(9)));
      if (!loc?.is_available) {
        toast = t.unavailable;
        return;
      }
      toast = t.selected(nameIn(loc, lang) ?? "");
      // Save first, then show the schedule for the newly chosen place, not the previous one.
      const { error } = await supabaseAdmin.from("profiles").update({ selected_location_id: loc.id }).eq("id", profile.id);
      if (error) throw new Error(`profile location save: ${error.message}`);
      if (profile.selected_location_id) await movePrayerReminders(profile.id, profile.selected_location_id, loc.id);
      await showPrayerTimes(chatId, { ...profile, selected_location_id: loc.id }, "today", 0, messageId);
      return;
    }
    if (data.startsWith("wx:")) {
      await showWeather(chatId, lang, Number(data.slice(3)), { kind: "now" }, messageId);
      return;
    }
    if (data.startsWith("fc:")) {
      const [, kind, loc, page] = data.split(":");
      const id = Number(loc);
      if (kind === "daily") await showWeather(chatId, lang, id, { kind: "daily" }, messageId);
      else if (kind === "hourly") await showWeather(chatId, lang, id, { kind: "hourly", page: Number(page) || 0 }, messageId);
      return;
    }
    toast = t.outdated;
  } catch (e) {
    console.error("Callback failed", data, e instanceof Error ? e.message : e);
    toast = T[lang].error.replace(/^⚠️\s*/, "");
  } finally {
    if (early) await early;
    else await tg("answerCallbackQuery", { callback_query_id: cb.id, ...(toast ? { text: toast.slice(0, 190) } : {}) }).catch(() => undefined);
  }
}

export async function handleUpdate(update: TgUpdate): Promise<void> {
  if (update.callback_query) {
    await handleCallback(update.callback_query);
    return;
  }
  if (update.my_chat_member && update.my_chat_member.chat.type === "private") {
    const status = update.my_chat_member.new_chat_member.status;
    await supabaseAdmin
      .from("profiles")
      .update({ bot_blocked: status === "kicked" })
      .eq("telegram_id", update.my_chat_member.from.id);
    return;
  }
  const msg = update.message;
  if (!msg) return;
  try {
    await handleMessage(msg);
  } catch (e) {
    console.error("Message failed", e instanceof Error ? e.message : e);
    if (msg.chat.type === "private" && msg.from) {
      const lang = guessFallbackLang(msg);
      await send(msg.chat.id, T[lang].error).catch(() => undefined);
    }
  }
}

function guessFallbackLang(msg: TgMessage): Lang {
  const code = msg.from?.language_code ?? "";
  return code.startsWith("ru") ? "ru" : code.startsWith("en") ? "en" : "uz";
}
