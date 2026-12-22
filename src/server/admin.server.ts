// In-bot admin panel: statistics, users (list, search, profile, ban, direct message), broadcasts,
// user messages inbox, admins, weather source health and CSV export. Only bot_admins reach this.
import { supabaseAdmin } from "@/server/supabase.server";
import { LANG_LABEL, T, asLang, type Lang } from "@/lib/bot/i18n";
import { fmtMinute } from "@/lib/bot/reminders";
import { esc } from "@/lib/bot/weather-text";
import {
  adminRecord,
  clearState,
  edit,
  getProfileByTelegramId,
  langOf,
  mainKeyboard,
  oneRelation,
  rows,
  send,
  setState,
  type BotState,
  type Btn,
  type Profile,
  type TgCallback,
  type TgMessage,
} from "./bot-core.server";
import { tg, TelegramError, tgUpload } from "./telegram-api.server";

const USERS_PAGE = 10;
const ADMIN_STATES = new Set(["bc_wait", "msg_user", "reply", "search", "add_admin"]);
export const isAdminState = (s: string) => ADMIN_STATES.has(s);

const FLAG: Record<string, string> = { uz: "🇺🇿", ru: "🇷🇺", en: "🇬🇧" };
const cancelKb = { inline_keyboard: [[{ text: "❌ Bekor qilish", callback_data: "a:cancel" }]] };
const backKb = (to = "a:home") => ({ inline_keyboard: [[{ text: "⬅️ Admin panel", callback_data: to }]] });

const fmtDate = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Tashkent",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date(iso))
    : "—";

const startOfTodayTashkent = () => {
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return new Date(`${d}T00:00:00+05:00`).toISOString();
};

async function count(table: "profiles" | "reminders" | "weather_requests" | "support_messages" | "broadcasts", build?: (q: any) => any) {
  let q = supabaseAdmin.from(table).select("id", { count: "exact", head: true });
  if (build) q = build(q);
  const { count: c } = await q;
  return c ?? 0;
}

// ---------- home ----------
export async function showAdminPanel(chatId: number, messageId?: number) {
  const dayAgo = new Date(Date.now() - 86400_000).toISOString();
  const [total, today, active, unanswered] = await Promise.all([
    count("profiles"),
    count("profiles", (q) => q.gte("created_at", startOfTodayTashkent())),
    count("profiles", (q) => q.gte("last_active_at", dayAgo)),
    count("support_messages", (q) => q.eq("answered", false)),
  ]);
  const text = [
    "👑 <b>Admin panel</b>",
    "",
    `👥 Jami foydalanuvchilar: <b>${total}</b>`,
    `🆕 Bugun qoʻshilgan: <b>${today}</b>`,
    `🟢 Soʻnggi 24 soatda faol: <b>${active}</b>`,
    `✉️ Javobsiz murojaatlar: <b>${unanswered}</b>`,
  ].join("\n");
  const kb: Btn[][] = [
    [
      { text: "📊 Statistika", callback_data: "a:stats" },
      { text: "👥 Foydalanuvchilar", callback_data: "a:ul:0" },
    ],
    [
      { text: "📢 Xabar yuborish", callback_data: "a:bc" },
      { text: "🔎 Qidirish", callback_data: "a:search" },
    ],
    [
      { text: `✉️ Murojaatlar${unanswered ? ` (${unanswered})` : ""}`, callback_data: "a:sup" },
      { text: "👑 Adminlar", callback_data: "a:admins" },
    ],
    [
      { text: "🛰 Manba holati", callback_data: "a:src" },
      { text: "📥 Eksport (CSV)", callback_data: "a:export" },
    ],
    [{ text: "📜 Xabarlar tarixi", callback_data: "a:bch" }],
    [{ text: "🔄 Yangilash", callback_data: "a:home" }],
  ];
  await edit(chatId, messageId, text, { reply_markup: { inline_keyboard: kb } });
}

// ---------- statistics ----------
async function showStats(chatId: number, messageId?: number) {
  const now = Date.now();
  const dayAgo = new Date(now - 86400_000).toISOString();
  const weekAgo = new Date(now - 7 * 86400_000).toISOString();
  const monthAgo = new Date(now - 30 * 86400_000).toISOString();
  const [total, newToday, newWeek, newMonth, active24, active7, blocked, banned, withPlace, subs, uz, ru, en, req24, req7] =
    await Promise.all([
      count("profiles"),
      count("profiles", (q) => q.gte("created_at", startOfTodayTashkent())),
      count("profiles", (q) => q.gte("created_at", weekAgo)),
      count("profiles", (q) => q.gte("created_at", monthAgo)),
      count("profiles", (q) => q.gte("last_active_at", dayAgo)),
      count("profiles", (q) => q.gte("last_active_at", weekAgo)),
      count("profiles", (q) => q.eq("bot_blocked", true)),
      count("profiles", (q) => q.eq("is_banned", true)),
      count("profiles", (q) => q.not("selected_location_id", "is", null)),
      count("reminders", (q) => q.eq("is_active", true)),
      count("profiles", (q) => q.eq("preferred_language", "uz")),
      count("profiles", (q) => q.eq("preferred_language", "ru")),
      count("profiles", (q) => q.eq("preferred_language", "en")),
      count("weather_requests", (q) => q.gte("created_at", dayAgo)),
      count("weather_requests", (q) => q.gte("created_at", weekAgo)),
    ]);

  const { data: reqs } = await supabaseAdmin
    .from("weather_requests")
    .select("location_id")
    .gte("created_at", weekAgo)
    .order("created_at", { ascending: false })
    .limit(1000);
  const tally = new Map<number, number>();
  for (const r of reqs ?? []) tally.set(r.location_id, (tally.get(r.location_id) ?? 0) + 1);
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  let topLines: string[] = [];
  if (top.length) {
    const { data: locs } = await supabaseAdmin.from("locations").select("id, name_uz").in("id", top.map(([id]) => id));
    const name = new Map((locs ?? []).map((l) => [l.id, l.name_uz]));
    topLines = top.map(([id, n], i) => `${i + 1}. ${esc(name.get(id) ?? String(id))} — ${n}`);
  }

  const text = [
    "📊 <b>Statistika</b>",
    "",
    "<b>Foydalanuvchilar</b>",
    `👥 Jami: <b>${total}</b>`,
    `🆕 Bugun: ${newToday} · 7 kun: ${newWeek} · 30 kun: ${newMonth}`,
    `🟢 Faol (24 soat): ${active24} · (7 kun): ${active7}`,
    `📍 Hudud tanlagan: ${withPlace}`,
    `🔔 Faol eslatmalar: ${subs}`,
    `🚷 Botni bloklagan: ${blocked}`,
    `⛔ Admin bloklagan: ${banned}`,
    "",
    "<b>Tillar</b>",
    `🇺🇿 ${uz} · 🇷🇺 ${ru} · 🇬🇧 ${en}`,
    "",
    "<b>Ob-havo soʻrovlari</b>",
    `24 soat: ${req24} · 7 kun: ${req7}`,
    ...(topLines.length ? ["", "<b>Top hududlar (7 kun)</b>", ...topLines] : []),
    "",
    `<i>Yangilandi: ${fmtDate(new Date().toISOString())}</i>`,
  ].join("\n");
  await edit(chatId, messageId, text, {
    reply_markup: {
      inline_keyboard: [
        [{ text: "🔄 Yangilash", callback_data: "a:stats" }],
        [{ text: "⬅️ Admin panel", callback_data: "a:home" }],
      ],
    },
  });
}

// ---------- users ----------
type ListRow = {
  telegram_id: number;
  full_name: string | null;
  username: string | null;
  preferred_language: string;
  is_banned: boolean;
  bot_blocked: boolean;
};

function userLine(u: ListRow, i: number) {
  const status = u.is_banned ? " ⛔" : u.bot_blocked ? " 🚷" : "";
  return `${i}. ${FLAG[u.preferred_language] ?? ""} <b>${esc(u.full_name ?? "—")}</b>${u.username ? ` @${esc(u.username)}` : ""} · <code>${u.telegram_id}</code>${status}`;
}

async function showUsers(chatId: number, messageId: number | undefined, page: number) {
  const total = await count("profiles");
  const pages = Math.max(1, Math.ceil(total / USERS_PAGE));
  const p = Math.min(Math.max(0, page), pages - 1);
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("telegram_id, full_name, username, preferred_language, is_banned, bot_blocked")
    .order("created_at", { ascending: false })
    .range(p * USERS_PAGE, p * USERS_PAGE + USERS_PAGE - 1);
  const list = (data ?? []) as ListRow[];
  const text = [
    `👥 <b>Foydalanuvchilar</b> — jami ${total}`,
    `<i>Eng yangilari birinchi. ⛔ — bloklangan, 🚷 — botni oʻchirgan</i>`,
    "",
    ...list.map((u, i) => userLine(u, p * USERS_PAGE + i + 1)),
    list.length ? "" : "Hozircha foydalanuvchi yoʻq.",
    "Batafsil koʻrish uchun tugmani bosing:",
  ].join("\n");
  const kb: Btn[][] = rows(
    list.map((u) => ({ text: `👤 ${(u.full_name ?? String(u.telegram_id)).slice(0, 24)}`, callback_data: `a:u:${u.telegram_id}` })),
    2,
  );
  const nav: Btn[] = [];
  if (p > 0) nav.push({ text: "◀️", callback_data: `a:ul:${p - 1}` });
  nav.push({ text: `${p + 1}/${pages}`, callback_data: "a:noop" });
  if (p < pages - 1) nav.push({ text: "▶️", callback_data: `a:ul:${p + 1}` });
  kb.push(nav);
  kb.push([
    { text: "🔎 Qidirish", callback_data: "a:search" },
    { text: "⬅️ Admin panel", callback_data: "a:home" },
  ]);
  await edit(chatId, messageId, text, { reply_markup: { inline_keyboard: kb } });
}

async function showUser(chatId: number, messageId: number | undefined, tid: number, viewerId: number) {
  const { data: u } = await supabaseAdmin
    .from("profiles")
    .select(
      "id, telegram_id, full_name, username, preferred_language, language_chosen, is_banned, bot_blocked, created_at, last_active_at, selected_location_id, locations(name_uz, regions(name_uz))",
    )
    .eq("telegram_id", tid)
    .maybeSingle();
  if (!u) {
    await edit(chatId, messageId, "Foydalanuvchi topilmadi.", { reply_markup: backKb("a:ul:0") });
    return;
  }
  const [{ data: ns }, supCount, target, viewer] = await Promise.all([
    supabaseAdmin.from("reminders").select("minute_of_day, is_active").eq("profile_id", u.id).order("minute_of_day"),
    count("support_messages", (q) => q.eq("telegram_id", tid)),
    adminRecord(tid),
    adminRecord(viewerId),
  ]);
  const loc = oneRelation(u.locations);
  const activeReminders = (ns ?? []).filter((r) => r.is_active);
  const notif = activeReminders.length ? activeReminders.map((r) => fmtMinute(r.minute_of_day)).join(", ") : "yoʻq";
  const text = [
    "👤 <b>Foydalanuvchi</b>",
    "",
    `Ism: <b>${esc(u.full_name ?? "—")}</b>`,
    `Username: ${u.username ? `@${esc(u.username)}` : "—"}`,
    `ID: <code>${u.telegram_id}</code> · <a href="tg://user?id=${u.telegram_id}">profilni ochish</a>`,
    `Til: ${LANG_LABEL[asLang(u.preferred_language)]}${u.language_chosen ? "" : " (hali tanlamagan)"}`,
    `Hudud: ${loc ? `${esc(loc.name_uz)} · ${esc(oneRelation(loc.regions)?.name_uz ?? "")}` : "—"}`,
    `Eslatmalar: ${notif}`,
    `Murojaatlar: ${supCount}`,
    `Qoʻshilgan: ${fmtDate(u.created_at)}`,
    `Oxirgi faollik: ${fmtDate(u.last_active_at)}`,
    `Holat: ${u.is_banned ? "⛔ bloklangan" : u.bot_blocked ? "🚷 botni oʻchirgan" : "✅ faol"}${target ? ` · 👑 admin${target.is_owner ? " (egasi)" : ""}` : ""}`,
  ].join("\n");
  const kb: Btn[][] = [[{ text: "✉️ Xabar yozish", callback_data: `a:msg:${tid}` }]];
  if (!target?.is_owner && tid !== viewerId) {
    kb.push([u.is_banned ? { text: "✅ Blokdan chiqarish", callback_data: `a:unban:${tid}` } : { text: "⛔ Bloklash", callback_data: `a:ban:${tid}` }]);
    if (viewer?.is_owner) {
      kb.push([target ? { text: "➖ Adminlikdan olish", callback_data: `a:rmadm:${tid}` } : { text: "👑 Admin qilish", callback_data: `a:mkadm:${tid}` }]);
    }
  }
  kb.push([
    { text: "⬅️ Roʻyxat", callback_data: "a:ul:0" },
    { text: "🏠 Panel", callback_data: "a:home" },
  ]);
  await edit(chatId, messageId, text, { reply_markup: { inline_keyboard: kb } });
}

async function searchUsers(chatId: number, query: string) {
  const q = query.trim().replace(/^@/, "");
  let req = supabaseAdmin
    .from("profiles")
    .select("telegram_id, full_name, username, preferred_language, is_banned, bot_blocked")
    .order("last_active_at", { ascending: false })
    .limit(10);
  if (/^\d{3,}$/.test(q)) req = req.eq("telegram_id", Number(q));
  else {
    const safe = q.replace(/[%_,()]/g, "");
    req = req.or(`username.ilike.%${safe}%,full_name.ilike.%${safe}%`);
  }
  const { data } = await req;
  const list = (data ?? []) as ListRow[];
  if (!list.length) {
    await send(chatId, `🔎 "${esc(q)}" boʻyicha hech kim topilmadi.`, {
      reply_markup: { inline_keyboard: [[{ text: "🔎 Qayta qidirish", callback_data: "a:search" }], [{ text: "⬅️ Admin panel", callback_data: "a:home" }]] },
    });
    return;
  }
  await send(chatId, [`🔎 <b>Natijalar</b> (${list.length})`, "", ...list.map((u, i) => userLine(u, i + 1))].join("\n"), {
    reply_markup: {
      inline_keyboard: [
        ...rows(
          list.map((u) => ({ text: `👤 ${(u.full_name ?? String(u.telegram_id)).slice(0, 24)}`, callback_data: `a:u:${u.telegram_id}` })),
          2,
        ),
        [{ text: "⬅️ Admin panel", callback_data: "a:home" }],
      ],
    },
  });
}

// ---------- direct messages ----------
export async function deliverToUser(adminChatId: number, msg: TgMessage, targetId: number, replying: boolean) {
  const target = await getProfileByTelegramId(targetId);
  if (!target?.telegram_chat_id) {
    await send(adminChatId, "⚠️ Foydalanuvchi topilmadi yoki botni hali ishga tushirmagan.");
    return;
  }
  const lang: Lang = langOf(target);
  try {
    await send(target.telegram_chat_id, T[lang].support.reply);
    await tg("copyMessage", { chat_id: target.telegram_chat_id, from_chat_id: msg.chat.id, message_id: msg.message_id });
    if (replying) await supabaseAdmin.from("support_messages").update({ answered: true }).eq("telegram_id", targetId).eq("answered", false);
    await send(adminChatId, `✅ Xabar yuborildi: <b>${esc(target.full_name ?? String(targetId))}</b>`, {
      reply_markup: { inline_keyboard: [[{ text: "👤 Profil", callback_data: `a:u:${targetId}` }, { text: "🏠 Panel", callback_data: "a:home" }]] },
    });
  } catch (e) {
    if (e instanceof TelegramError && e.status === 403) {
      await supabaseAdmin.from("profiles").update({ bot_blocked: true }).eq("telegram_id", targetId);
      await send(adminChatId, "🚷 Foydalanuvchi botni bloklagan — xabar yetkazilmadi.");
    } else {
      await send(adminChatId, `⚠️ Yuborib boʻlmadi: ${esc(e instanceof Error ? e.message : String(e)).slice(0, 300)}`);
    }
  }
}

async function showSupport(chatId: number, messageId?: number) {
  const { data } = await supabaseAdmin
    .from("support_messages")
    .select("telegram_id, text, answered, created_at, profiles(full_name, username)")
    .order("created_at", { ascending: false })
    .limit(10);
  const list = data ?? [];
  const lines = list.map((m, i) => {
    const p = oneRelation(m.profiles);
    return `${i + 1}. ${m.answered ? "✅" : "🆕"} <b>${esc(p?.full_name ?? String(m.telegram_id))}</b>${p?.username ? ` @${esc(p.username)}` : ""} · ${fmtDate(m.created_at)}\n   ${esc((m.text ?? "").slice(0, 120))}`;
  });
  const unique = [...new Map(list.filter((m) => !m.answered).map((m) => [m.telegram_id, m])).values()].slice(0, 6);
  const kb: Btn[][] = unique.map((m) => {
    const p = oneRelation(m.profiles);
    return [{ text: `↩️ ${(p?.full_name ?? String(m.telegram_id)).slice(0, 28)}`, callback_data: `a:reply:${m.telegram_id}` }];
  });
  kb.push([{ text: "⬅️ Admin panel", callback_data: "a:home" }]);
  await edit(chatId, messageId, ["✉️ <b>Soʻnggi murojaatlar</b>", "", ...(lines.length ? lines : ["Hozircha murojaat yoʻq."])].join("\n"), {
    reply_markup: { inline_keyboard: kb },
  });
}

// ---------- admins ----------
async function showAdmins(chatId: number, messageId: number | undefined, viewerId: number) {
  const { data: admins } = await supabaseAdmin.from("bot_admins").select("telegram_id, is_owner, created_at").order("created_at");
  const ids = (admins ?? []).map((a) => a.telegram_id);
  const { data: profs } = ids.length
    ? await supabaseAdmin.from("profiles").select("telegram_id, full_name, username").in("telegram_id", ids)
    : { data: [] as { telegram_id: number; full_name: string | null; username: string | null }[] };
  const byId = new Map((profs ?? []).map((p) => [Number(p.telegram_id), p]));
  const viewer = await adminRecord(viewerId);
  const lines = (admins ?? []).map((a, i) => {
    const p = byId.get(Number(a.telegram_id));
    return `${i + 1}. ${a.is_owner ? "👑" : "🛡"} <b>${esc(p?.full_name ?? "—")}</b>${p?.username ? ` @${esc(p.username)}` : ""} · <code>${a.telegram_id}</code>`;
  });
  const kb: Btn[][] = [];
  if (viewer?.is_owner) {
    kb.push([{ text: "➕ Admin qoʻshish", callback_data: "a:addadm" }]);
    for (const a of admins ?? []) {
      if (!a.is_owner) kb.push([{ text: `➖ ${byId.get(Number(a.telegram_id))?.full_name ?? a.telegram_id}`, callback_data: `a:rmadm:${a.telegram_id}` }]);
    }
  }
  kb.push([{ text: "⬅️ Admin panel", callback_data: "a:home" }]);
  await edit(chatId, messageId, ["👑 <b>Adminlar</b>", "", ...lines, "", viewer?.is_owner ? "" : "<i>Adminlarni faqat bot egasi boshqaradi.</i>"].join("\n"), {
    reply_markup: { inline_keyboard: kb },
  });
}

// ---------- weather source health ----------
async function showSource(chatId: number, messageId?: number) {
  const dayAgo = new Date(Date.now() - 86400_000).toISOString();
  const { data: logs } = await supabaseAdmin
    .from("weather_source_logs")
    .select("status, response_time, error_message, created_at")
    .gte("created_at", dayAgo)
    .order("created_at", { ascending: false })
    .limit(1000);
  const list = logs ?? [];
  const ok = list.filter((l) => l.status === "success");
  const bad = list.filter((l) => l.status !== "success");
  const avg = ok.length ? Math.round(ok.reduce((s, l) => s + (l.response_time ?? 0), 0) / ok.length) : null;
  const { count: cached } = await supabaseAdmin.from("current_weather").select("id", { count: "exact", head: true });
  const text = [
    "🛰 <b>Manba holati</b>",
    "",
    `Soʻnggi 24 soat: ✅ ${ok.length} muvaffaqiyatli · ❌ ${bad.length} xato`,
    `Oʻrtacha javob vaqti: ${avg !== null ? `${avg} ms` : "—"}`,
    `Oxirgi muvaffaqiyatli: ${fmtDate(ok[0]?.created_at)}`,
    `Keshdagi hududlar: ${cached ?? 0}`,
    bad[0] ? `\nOxirgi xato (${fmtDate(bad[0].created_at)}):\n<code>${esc((bad[0].error_message ?? bad[0].status).slice(0, 300))}</code>` : "",
    "",
    "<i>Maʼlumot har hudud uchun 30 daqiqada bir marta yangilanadi.</i>",
  ].join("\n");
  await edit(chatId, messageId, text, {
    reply_markup: { inline_keyboard: [[{ text: "🔄 Yangilash", callback_data: "a:src" }], [{ text: "⬅️ Admin panel", callback_data: "a:home" }]] },
  });
}

// ---------- CSV export ----------
const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

async function exportUsers(chatId: number) {
  const header = ["telegram_id", "full_name", "username", "language", "location", "is_banned", "bot_blocked", "created_at", "last_active_at"];
  const lines = [header.join(",")];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabaseAdmin
      .from("profiles")
      .select("telegram_id, full_name, username, preferred_language, is_banned, bot_blocked, created_at, last_active_at, locations(name_uz)")
      .order("created_at")
      .range(from, from + 999);
    const batch = data ?? [];
    for (const u of batch) {
      const loc = oneRelation(u.locations);
      lines.push(
        [u.telegram_id, u.full_name, u.username, u.preferred_language, loc?.name_uz, u.is_banned, u.bot_blocked, u.created_at, u.last_active_at]
          .map(csvCell)
          .join(","),
      );
    }
    if (batch.length < 1000) break;
  }
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("caption", `📥 Foydalanuvchilar roʻyxati — ${lines.length - 1} ta`);
  const stamp = new Date().toISOString().slice(0, 10);
  form.append("document", new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv" }), `users-${stamp}.csv`);
  await tgUpload("sendDocument", form);
}

// ---------- broadcasts ----------
const AUDIENCE_LABEL: Record<string, string> = { all: "Hammaga", uz: "🇺🇿 Oʻzbek tilidagilar", ru: "🇷🇺 Rus tilidagilar", en: "🇬🇧 Ingliz tilidagilar" };

function audienceQuery(audience: string, excludeChat: number) {
  let q = supabaseAdmin
    .from("profiles")
    .select("id, telegram_chat_id")
    .eq("bot_blocked", false)
    .eq("is_banned", false)
    .not("telegram_chat_id", "is", null)
    .neq("telegram_chat_id", excludeChat);
  if (audience !== "all") q = q.eq("preferred_language", audience);
  return q;
}

async function audienceCount(audience: string, excludeChat: number) {
  let q = supabaseAdmin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("bot_blocked", false)
    .eq("is_banned", false)
    .not("telegram_chat_id", "is", null)
    .neq("telegram_chat_id", excludeChat);
  if (audience !== "all") q = q.eq("preferred_language", audience);
  const { count: c } = await q;
  return c ?? 0;
}

async function prepareBroadcast(msg: TgMessage) {
  const chatId = msg.chat.id;
  const { data: b, error } = await supabaseAdmin
    .from("broadcasts")
    .insert({ admin_telegram_id: msg.from!.id, source_chat_id: chatId, source_message_id: msg.message_id })
    .select("id")
    .single();
  if (error || !b) throw new Error(error?.message ?? "broadcast not saved");
  const [all, uz, ru, en] = await Promise.all(["all", "uz", "ru", "en"].map((a) => audienceCount(a, chatId)));
  await send(chatId, "👆 <b>Xabar koʻrinishi yuqorida.</b>\n\nKimga yuboramiz?", {
    reply_to_message_id: msg.message_id,
    reply_markup: {
      inline_keyboard: [
        [{ text: `👥 Hammaga (${all})`, callback_data: `a:bcs:${b.id}:all` }],
        [
          { text: `🇺🇿 (${uz})`, callback_data: `a:bcs:${b.id}:uz` },
          { text: `🇷🇺 (${ru})`, callback_data: `a:bcs:${b.id}:ru` },
          { text: `🇬🇧 (${en})`, callback_data: `a:bcs:${b.id}:en` },
        ],
        [{ text: "❌ Bekor qilish", callback_data: `a:bcx:${b.id}` }],
      ],
    },
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type SendResult = "sent" | "blocked" | "failed" | "limit";

async function copyTo(chat: number, fromChat: number, messageId: number): Promise<SendResult> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await tg("copyMessage", { chat_id: chat, from_chat_id: fromChat, message_id: messageId });
      return "sent";
    } catch (e) {
      if (e instanceof TelegramError) {
        if (e.status === 403) return "blocked";
        if (e.status === 429 && attempt === 0) {
          await sleep(Math.min(30, e.retryAfter ?? 3) * 1000);
          continue;
        }
        if (e.status === 400 && /chat not found|user is deactivated/i.test(e.description)) return "blocked";
        return "failed";
      }
      // Not a Telegram answer (the request itself failed): stop and let the admin resume.
      return "limit";
    }
  }
  return "failed";
}

function progressText(b: { audience: string; total: number; sent: number; failed: number; blocked: number }, status: string) {
  const done = b.sent + b.failed + b.blocked;
  const pct = b.total ? Math.min(100, Math.round((done / b.total) * 100)) : 100;
  const bar = "▓".repeat(Math.round(pct / 10)) + "░".repeat(10 - Math.round(pct / 10));
  return [
    `📢 <b>Xabar yuborish</b> — ${AUDIENCE_LABEL[b.audience] ?? b.audience}`,
    "",
    `${bar} ${pct}%`,
    `✅ Yuborildi: ${b.sent}`,
    `🚷 Botni bloklagan: ${b.blocked}`,
    `❌ Xato: ${b.failed}`,
    `👥 Jami: ${b.total}`,
    "",
    status,
  ].join("\n");
}

async function runBroadcast(id: string, chatId: number, audience?: string) {
  // Claim the broadcast so a double tap or a retried update never sends it twice.
  const patch: { status: string; audience?: string } = { status: "sending" };
  if (audience) patch.audience = audience;
  const { data: claimed } = await supabaseAdmin
    .from("broadcasts")
    .update(patch)
    .eq("id", id)
    .in("status", ["draft", "paused"])
    .select("*")
    .maybeSingle();
  if (!claimed) return "Bu xabar allaqachon yuborilmoqda yoki yakunlangan";
  const b = { ...claimed };
  if (!b.total) b.total = await audienceCount(b.audience, b.source_chat_id);

  let progressId = b.progress_message_id ? Number(b.progress_message_id) : null;
  if (!progressId) {
    const m = await send(chatId, progressText(b, "⏳ Yuborilmoqda..."));
    progressId = m.message_id;
  }
  await supabaseAdmin.from("broadcasts").update({ total: b.total, progress_message_id: progressId }).eq("id", id);

  let cursor: string | null = b.last_profile_id;
  let stopped = false;
  let batchNo = 0;
  outer: for (;;) {
    let q = audienceQuery(b.audience, b.source_chat_id).order("id").limit(500);
    if (cursor) q = q.gt("id", cursor);
    const { data: targets } = await q;
    if (!targets?.length) break;
    const blockedIds: string[] = [];
    for (let i = 0; i < targets.length; i += 25) {
      const batch = targets.slice(i, i + 25);
      const results = await Promise.all(batch.map((t) => copyTo(Number(t.telegram_chat_id), b.source_chat_id, b.source_message_id)));
      for (let j = 0; j < batch.length; j++) {
        const r = results[j];
        if (r === "limit") {
          stopped = true;
          continue;
        }
        if (r === "sent") b.sent++;
        else if (r === "blocked") {
          b.blocked++;
          blockedIds.push(batch[j]!.id);
        } else b.failed++;
      }
      if (stopped) {
        const firstStop = results.findIndex((r) => r === "limit");
        cursor = firstStop > 0 ? batch[firstStop - 1]!.id : i > 0 ? targets[i - 1]!.id : cursor;
        if (blockedIds.length) await supabaseAdmin.from("profiles").update({ bot_blocked: true }).in("id", blockedIds);
        break outer;
      }
      cursor = batch[batch.length - 1]!.id;
      batchNo++;
      if (batchNo % 4 === 0) {
        await supabaseAdmin.from("broadcasts").update({ sent: b.sent, failed: b.failed, blocked: b.blocked, last_profile_id: cursor }).eq("id", id);
        await edit(chatId, progressId, progressText(b, "⏳ Yuborilmoqda...")).catch(() => undefined);
      }
      await sleep(1000);
    }
    if (blockedIds.length) await supabaseAdmin.from("profiles").update({ bot_blocked: true }).in("id", blockedIds);
    if (targets.length < 500) break;
  }

  if (stopped) {
    await supabaseAdmin
      .from("broadcasts")
      .update({ status: "paused", sent: b.sent, failed: b.failed, blocked: b.blocked, last_profile_id: cursor })
      .eq("id", id);
    await edit(chatId, progressId, progressText(b, "⏸ Toʻxtab qoldi. Qolganlariga davom ettirish uchun tugmani bosing."), {
      reply_markup: { inline_keyboard: [[{ text: "▶️ Davom ettirish", callback_data: `a:bcr:${id}` }]] },
    });
    return "Toʻxtatildi";
  }
  await supabaseAdmin
    .from("broadcasts")
    .update({ status: "done", sent: b.sent, failed: b.failed, blocked: b.blocked, last_profile_id: cursor, finished_at: new Date().toISOString() })
    .eq("id", id);
  await edit(chatId, progressId, progressText(b, "✅ <b>Yakunlandi</b>"), { reply_markup: backKb() });
  return "Yakunlandi";
}

async function showBroadcastHistory(chatId: number, messageId?: number) {
  const { data } = await supabaseAdmin
    .from("broadcasts")
    .select("audience, status, total, sent, failed, blocked, created_at")
    .neq("status", "draft")
    .order("created_at", { ascending: false })
    .limit(10);
  const icon: Record<string, string> = { done: "✅", sending: "⏳", paused: "⏸", cancelled: "❌" };
  const lines = (data ?? []).map(
    (b, i) => `${i + 1}. ${icon[b.status] ?? "•"} ${fmtDate(b.created_at)} · ${AUDIENCE_LABEL[b.audience] ?? b.audience}\n   ✅ ${b.sent} · 🚷 ${b.blocked} · ❌ ${b.failed} / ${b.total}`,
  );
  await edit(chatId, messageId, ["📜 <b>Xabarlar tarixi</b>", "", ...(lines.length ? lines : ["Hali xabar yuborilmagan."])].join("\n"), {
    reply_markup: backKb(),
  });
}

// ---------- state handling (admin typed something after a prompt) ----------
export async function handleAdminState(msg: TgMessage, state: BotState, _profile: Profile) {
  const chatId = msg.chat.id;
  const adminId = msg.from!.id;
  const text = (msg.text ?? "").trim();
  await clearState(adminId);
  switch (state.state) {
    case "bc_wait":
      return prepareBroadcast(msg);
    case "msg_user":
    case "reply":
      return deliverToUser(chatId, msg, Number(state.data["target"]), state.state === "reply");
    case "search":
      if (!text) return send(chatId, "Qidirish uchun matn yuboring.", { reply_markup: backKb() });
      return searchUsers(chatId, text);
    case "add_admin": {
      const rec = await adminRecord(adminId);
      if (!rec?.is_owner) return send(chatId, "⛔ Faqat bot egasi admin qoʻsha oladi.");
      const id = Number(text.replace(/\D/g, ""));
      if (!id) return send(chatId, "⚠️ Telegram ID raqam boʻlishi kerak.", { reply_markup: backKb("a:admins") });
      await supabaseAdmin.from("bot_admins").upsert({ telegram_id: id, added_by: adminId }, { onConflict: "telegram_id", ignoreDuplicates: true });
      const p = await getProfileByTelegramId(id);
      if (p?.telegram_chat_id) {
        await send(p.telegram_chat_id, "👑 Sizga admin huquqi berildi. /admin", { reply_markup: mainKeyboard(langOf(p), true) }).catch(() => undefined);
      }
      return send(chatId, `✅ <code>${id}</code> admin qilindi.`, { reply_markup: backKb("a:admins") });
    }
  }
}

// ---------- callbacks ----------
export async function handleAdminCallback(cb: TgCallback, chatId: number, messageId: number | undefined): Promise<string | undefined> {
  const data = cb.data ?? "";
  const parts = data.split(":");
  const action = parts[1];
  const arg = parts[2] ?? "";
  const adminId = cb.from.id;

  switch (action) {
    case "noop":
      return;
    case "home":
      await clearState(adminId);
      await showAdminPanel(chatId, messageId);
      return;
    case "cancel":
      await clearState(adminId);
      await showAdminPanel(chatId, messageId);
      return "Bekor qilindi";
    case "stats":
      await showStats(chatId, messageId);
      return;
    case "ul":
      await showUsers(chatId, messageId, Number(arg) || 0);
      return;
    case "u":
      await showUser(chatId, messageId, Number(arg), adminId);
      return;
    case "search":
      await setState(adminId, "search");
      await send(chatId, "🔎 Foydalanuvchi ismi, @username yoki Telegram ID raqamini yuboring:", { reply_markup: cancelKb });
      return;
    case "msg":
    case "reply": {
      const target = Number(arg);
      const p = await getProfileByTelegramId(target);
      await setState(adminId, action === "msg" ? "msg_user" : "reply", { target });
      await send(
        chatId,
        `✉️ <b>${esc(p?.full_name ?? String(target))}</b> uchun xabaringizni yuboring (matn, rasm, video, fayl...):`,
        { reply_markup: cancelKb },
      );
      return;
    }
    case "ban":
    case "unban": {
      const target = Number(arg);
      const rec = await adminRecord(target);
      if (rec?.is_owner || target === adminId) return "Buni bloklab boʻlmaydi";
      await supabaseAdmin.from("profiles").update({ is_banned: action === "ban" }).eq("telegram_id", target);
      await showUser(chatId, messageId, target, adminId);
      return action === "ban" ? "⛔ Bloklandi" : "✅ Blokdan chiqarildi";
    }
    case "mkadm":
    case "rmadm": {
      const viewer = await adminRecord(adminId);
      if (!viewer?.is_owner) return "Faqat bot egasi";
      const target = Number(arg);
      if (action === "mkadm") {
        await supabaseAdmin.from("bot_admins").upsert({ telegram_id: target, added_by: adminId }, { onConflict: "telegram_id", ignoreDuplicates: true });
        const p = await getProfileByTelegramId(target);
        if (p?.telegram_chat_id) {
          await send(p.telegram_chat_id, "👑 Sizga admin huquqi berildi. /admin", { reply_markup: mainKeyboard(langOf(p), true) }).catch(() => undefined);
        }
      } else {
        await supabaseAdmin.from("bot_admins").delete().eq("telegram_id", target).eq("is_owner", false);
      }
      if (data.includes("rmadm") && cb.message?.text?.startsWith("👑 Adminlar")) await showAdmins(chatId, messageId, adminId);
      else await showUser(chatId, messageId, target, adminId);
      return action === "mkadm" ? "👑 Admin qilindi" : "➖ Adminlikdan olindi";
    }
    case "admins":
      await showAdmins(chatId, messageId, adminId);
      return;
    case "addadm": {
      const viewer = await adminRecord(adminId);
      if (!viewer?.is_owner) return "Faqat bot egasi";
      await setState(adminId, "add_admin");
      await send(chatId, "➕ Yangi adminning Telegram ID raqamini yuboring:", { reply_markup: cancelKb });
      return;
    }
    case "sup":
      await showSupport(chatId, messageId);
      return;
    case "src":
      await showSource(chatId, messageId);
      return;
    case "export":
      await tg("sendChatAction", { chat_id: chatId, action: "upload_document" }).catch(() => undefined);
      try {
        await exportUsers(chatId);
        return "📥 Fayl yuborildi";
      } catch (e) {
        await send(chatId, `⚠️ Eksport amalga oshmadi: ${esc(e instanceof Error ? e.message : String(e)).slice(0, 300)}`);
        return;
      }
    case "bc":
      await setState(adminId, "bc_wait");
      await send(
        chatId,
        "📢 <b>Xabar yuborish</b>\n\nFoydalanuvchilarga yuboriladigan xabarni hozir shu yerga yuboring — matn, rasm, video, ovozli xabar, fayl yoki boshqa post. Xabar aynan shu koʻrinishda yetkaziladi.",
        { reply_markup: cancelKb },
      );
      return;
    case "bcs": {
      const audience = parts[3] ?? "all";
      await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "📢 Yuborish boshlandi" }).catch(() => undefined);
      await edit(chatId, messageId, `📢 Yuborish boshlandi: ${AUDIENCE_LABEL[audience] ?? audience}`);
      return runBroadcast(arg, chatId, audience);
    }
    case "bcr":
      await tg("answerCallbackQuery", { callback_query_id: cb.id, text: "▶️ Davom etmoqda" }).catch(() => undefined);
      return runBroadcast(arg, chatId);
    case "bcx":
      await supabaseAdmin.from("broadcasts").update({ status: "cancelled" }).eq("id", arg).eq("status", "draft");
      await edit(chatId, messageId, "❌ Xabar yuborish bekor qilindi.", { reply_markup: backKb() });
      return "Bekor qilindi";
    case "bch":
      await showBroadcastHistory(chatId, messageId);
      return;
  }
  return;
}
