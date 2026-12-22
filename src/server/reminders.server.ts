// "🔔 Eslatma qoʻshish": step-by-step daily reminder wizard (place → time → days → confirm) and
// reminder management (list, edit, delete). The wizard draft travels inside callback data, so a
// screen always carries its own state; only the typed "HH:MM" step is kept in bot_states.
import { supabaseAdmin } from "@/server/supabase.server";
import { LANG_LABEL, REGION_SHORT, T, type Lang } from "@/lib/bot/i18n";
import { districtKeyboard, regionKeyboard, rows, type Btn } from "@/lib/bot/keyboards";
import {
  ALL_DAYS,
  daysToMask,
  decodeDraft,
  DEFAULT_EVENING,
  DEFAULT_MORNING,
  EMPTY_DRAFT,
  encodeDraft,
  fmtMinute,
  initialLastSent,
  MAX_REMINDERS,
  maskToDays,
  nextStep,
  parseTime,
  repeatLabel,
  repeatTypeOf,
  rmCb,
  WEEKDAYS,
  WEEKENDS,
  type Draft,
} from "@/lib/bot/reminders";
import { esc } from "@/lib/bot/weather-text";
import { tashkentNow } from "@/lib/weather/format";
import {
  clearState,
  edit,
  getLocation,
  langOf,
  LOCATION_COLS,
  nameIn,
  send,
  setState,
  type BotState,
  type LocationRow,
  type Profile,
  type TgCallback,
  type TgMessage,
} from "./bot-core.server";
import { getRegion, listDistricts, listRegions } from "./places.server";

const CANCEL = "rm:x";

type ReminderRow = {
  id: number;
  location_id: number;
  minute_of_day: number;
  selected_days: number[];
  is_active: boolean;
  last_sent_on: string | null;
  locations: LocationRow | null;
};

function shortPlace(loc: LocationRow | null, lang: Lang) {
  if (!loc) return "—";
  const region = loc.regions ? (REGION_SHORT[lang][loc.regions.slug] ?? nameIn(loc.regions, lang)) : null;
  return `${nameIn(loc, lang)}${region ? `, ${region}` : ""}`;
}

async function listReminders(profileId: string): Promise<ReminderRow[]> {
  const { data, error } = await supabaseAdmin
    .from("reminders")
    .select(`id, location_id, minute_of_day, selected_days, is_active, last_sent_on, locations(${LOCATION_COLS})`)
    .eq("profile_id", profileId)
    .order("minute_of_day");
  if (error) throw new Error(`reminders: ${error.message}`);
  return (data ?? []) as unknown as ReminderRow[];
}

async function ownReminder(profileId: string, id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const { data } = await supabaseAdmin
    .from("reminders")
    .select(`id, location_id, minute_of_day, selected_days, is_active, last_sent_on, locations(${LOCATION_COLS})`)
    .eq("id", id)
    .eq("profile_id", profileId)
    .maybeSingle();
  return (data as unknown as ReminderRow | null) ?? null;
}

const nowMinute = () => {
  const n = tashkentNow();
  return { date: n.date, minute: n.hour * 60 + n.minute };
};

// ---------- screens ----------
function header(lang: Lang, step: number) {
  return `${T[lang].rem.setupTitle}\n<i>${T[lang].rem.step(step)}</i>`;
}

async function showIntro(chatId: number, lang: Lang, d: Draft, messageId?: number) {
  const r = T[lang].rem;
  await edit(chatId, messageId, `${header(lang, 1)}\n\n${r.askPlace}`, {
    reply_markup: { inline_keyboard: [[{ text: r.pickPlace, callback_data: rmCb("regs", "", d) }], [{ text: T[lang].cancel, callback_data: CANCEL }]] },
  });
}

async function showRegionsStep(chatId: number, lang: Lang, d: Draft, messageId?: number) {
  const regions = await listRegions();
  await edit(chatId, messageId, `${header(lang, 1)}\n\n${T[lang].chooseRegion}`, {
    reply_markup: regionKeyboard(lang, regions, (id) => rmCb("reg", `${id}.0`, d), CANCEL),
  });
}

async function showDistrictsStep(chatId: number, lang: Lang, d: Draft, regionId: number, page: number, messageId?: number) {
  const [region, places] = await Promise.all([getRegion(regionId), listDistricts(regionId, lang)]);
  if (!region) return showRegionsStep(chatId, lang, d, messageId);
  await edit(chatId, messageId, `${header(lang, 1)}\n\n${T[lang].chooseDistrict(esc(nameIn(region, lang)))}`, {
    reply_markup: districtKeyboard(lang, places, page, {
      place: (id) => rmCb("loc", id, d),
      page: (p) => rmCb("reg", `${regionId}.${p}`, d),
      back: rmCb("regs", "", d),
      cancel: CANCEL,
    }),
  });
}

async function showTimeStep(chatId: number, lang: Lang, d: Draft, messageId?: number) {
  const r = T[lang].rem;
  await edit(chatId, messageId, `${header(lang, 2)}\n\n${r.askTime}\n<i>${r.tz}</i>`, {
    reply_markup: {
      inline_keyboard: [
        [{ text: r.morning, callback_data: rmCb("min", DEFAULT_MORNING, d) }],
        [{ text: r.evening, callback_data: rmCb("min", DEFAULT_EVENING, d) }],
        [{ text: r.custom, callback_data: rmCb("hours", "", d) }],
        [{ text: T[lang].cancel, callback_data: CANCEL }],
      ],
    },
  });
}

async function showHours(chatId: number, lang: Lang, d: Draft, messageId?: number) {
  const r = T[lang].rem;
  const hours = [6, 7, 8, 9, 10, 11];
  await edit(chatId, messageId, `${header(lang, 2)}\n\n${r.pickHour}`, {
    reply_markup: {
      inline_keyboard: [
        ...rows(
          hours.map((h) => ({ text: fmtMinute(h * 60), callback_data: rmCb("min", h * 60, d) })),
          2,
        ),
        [{ text: r.otherTime, callback_data: rmCb("type", "", d) }],
        [
          { text: T[lang].back, callback_data: rmCb("time", "", d) },
          { text: T[lang].cancel, callback_data: CANCEL },
        ],
      ],
    },
  });
}

async function showDaysStep(chatId: number, lang: Lang, d: Draft, messageId?: number) {
  const r = T[lang].rem;
  await edit(chatId, messageId, `${header(lang, 3)}\n\n${r.askDays}`, {
    reply_markup: {
      inline_keyboard: [
        [{ text: r.everyDay, callback_data: rmCb("rep", ALL_DAYS, d) }],
        [{ text: r.weekdays, callback_data: rmCb("rep", WEEKDAYS, d) }],
        [{ text: r.weekends, callback_data: rmCb("rep", WEEKENDS, d) }],
        [{ text: r.customDays, callback_data: rmCb("pick", d.mask, d) }],
        [{ text: T[lang].cancel, callback_data: CANCEL }],
      ],
    },
  });
}

async function showDayPicker(chatId: number, lang: Lang, d: Draft, mask: number, messageId?: number) {
  const r = T[lang].rem;
  const dayBtns: Btn[] = r.weekdayShort.map((name, i) => ({
    text: `${mask & (1 << i) ? "✅" : "⬜"} ${name}`,
    callback_data: rmCb("pick", mask ^ (1 << i), d),
  }));
  await edit(chatId, messageId, `${header(lang, 3)}\n\n${r.pickDays}`, {
    reply_markup: {
      inline_keyboard: [
        ...rows(dayBtns, 4),
        [{ text: r.done, callback_data: rmCb("rep", mask, d) }],
        [
          { text: T[lang].back, callback_data: rmCb("days", "", d) },
          { text: T[lang].cancel, callback_data: CANCEL },
        ],
      ],
    },
  });
}

async function showSummary(chatId: number, lang: Lang, d: Draft, messageId?: number) {
  const r = T[lang].rem;
  const loc = await getLocation(d.loc);
  const text = [
    `${r.summaryTitle}\n<i>${r.step(4)}</i>`,
    "",
    `${r.place}: <b>${esc(shortPlace(loc, lang))}</b>`,
    `${r.time}: <b>${fmtMinute(d.min)}</b>`,
    `${r.repeat}: <b>${esc(repeatLabel(d.mask, lang))}</b>`,
    `${r.language}: ${LANG_LABEL[lang]}`,
    "",
    d.edit ? r.saveQ : r.confirmQ,
  ].join("\n");
  await edit(chatId, messageId, text, {
    reply_markup: {
      inline_keyboard: [
        [{ text: d.edit ? r.save : r.confirm, callback_data: rmCb("ok", "", d) }],
        [{ text: r.change, callback_data: rmCb("chg", "", d) }],
        [{ text: T[lang].cancel, callback_data: CANCEL }],
      ],
    },
  });
}

async function showChange(chatId: number, lang: Lang, d: Draft, messageId?: number) {
  const r = T[lang].rem;
  await edit(chatId, messageId, r.changeWhat, {
    reply_markup: {
      inline_keyboard: [
        [{ text: r.changePlace, callback_data: rmCb("regs", "", d) }],
        [
          { text: r.changeTime, callback_data: rmCb("time", "", d) },
          { text: r.changeDays, callback_data: rmCb("days", "", d) },
        ],
        [{ text: T[lang].back, callback_data: rmCb("sum", "", d) }],
      ],
    },
  });
}

/** Moves the wizard to its first missing step (or the summary when everything is set). */
async function goNext(chatId: number, lang: Lang, d: Draft, messageId?: number) {
  switch (nextStep(d)) {
    case "place":
      return showRegionsStep(chatId, lang, d, messageId);
    case "time":
      return showTimeStep(chatId, lang, d, messageId);
    case "days":
      return showDaysStep(chatId, lang, d, messageId);
    default:
      return showSummary(chatId, lang, d, messageId);
  }
}

function reminderLine(r: ReminderRow, i: number, lang: Lang) {
  const mask = daysToMask(r.selected_days);
  return `${i + 1}. 📍 <b>${esc(shortPlace(r.locations, lang))}</b>\n     ⏰ ${fmtMinute(r.minute_of_day)} · 📅 ${esc(repeatLabel(mask, lang))} · ${T[lang].rem.active}`;
}

/** Entry point of the menu button: the user's reminders, or the setup wizard when there are none. */
export async function showReminderHome(chatId: number, profile: Profile, messageId?: number) {
  const lang = langOf(profile);
  const r = T[lang].rem;
  const list = await listReminders(profile.id);
  if (!list.length) return showIntro(chatId, lang, { ...EMPTY_DRAFT }, messageId);
  const text = [r.listTitle, "", ...list.map((x, i) => reminderLine(x, i, lang)), "", `<i>${r.tz}</i>`].join("\n");
  const kb: Btn[][] = [];
  if (list.length < MAX_REMINDERS) kb.push([{ text: r.add, callback_data: "rm:new" }]);
  kb.push([{ text: r.edit, callback_data: "rm:edit" }], [{ text: r.del, callback_data: "rm:del" }], [{ text: T[lang].cancel, callback_data: CANCEL }]);
  await edit(chatId, messageId, text, { reply_markup: { inline_keyboard: kb } });
}

async function showPicker(chatId: number, profile: Profile, kind: "edit" | "del", messageId?: number) {
  const lang = langOf(profile);
  const r = T[lang].rem;
  const list = await listReminders(profile.id);
  if (!list.length) return showReminderHome(chatId, profile, messageId);
  const kb: Btn[][] = list.map((x) => [
    {
      text: `${kind === "edit" ? "✏️" : "🔕"} ${fmtMinute(x.minute_of_day)} · ${shortPlace(x.locations, lang)}`.slice(0, 60),
      callback_data: `rm:${kind === "edit" ? "e" : "d"}:${x.id}`,
    },
  ]);
  kb.push([{ text: T[lang].back, callback_data: "rm:home" }]);
  await edit(chatId, messageId, kind === "edit" ? r.pickEdit : r.pickDel, { reply_markup: { inline_keyboard: kb } });
}

// ---------- saving ----------
async function save(chatId: number, profile: Profile, d: Draft, messageId?: number): Promise<string | undefined> {
  const lang = langOf(profile);
  const r = T[lang].rem;
  if (nextStep(d) !== "summary") {
    await goNext(chatId, lang, d, messageId);
    return;
  }
  const loc = await getLocation(d.loc);
  if (!loc?.is_available) return T[lang].unavailable;

  const now = nowMinute();
  const base = {
    location_id: d.loc,
    minute_of_day: d.min,
    repeat_type: repeatTypeOf(d.mask),
    selected_days: maskToDays(d.mask),
    is_active: true,
    updated_at: new Date().toISOString(),
  };

  let error: { code?: string; message: string } | null = null;
  if (d.edit) {
    const existing = await ownReminder(profile.id, d.edit);
    if (!existing) return r.notFound;
    // Already delivered today → keep it delivered; otherwise start today only if the new time is still ahead.
    const lastSent = existing.last_sent_on === now.date ? now.date : initialLastSent(d.min, now);
    ({ error } = await supabaseAdmin
      .from("reminders")
      .update({ ...base, last_sent_on: lastSent })
      .eq("id", d.edit)
      .eq("profile_id", profile.id));
  } else {
    const { count } = await supabaseAdmin.from("reminders").select("id", { count: "exact", head: true }).eq("profile_id", profile.id);
    if ((count ?? 0) >= MAX_REMINDERS) return r.limit(MAX_REMINDERS);
    ({ error } = await supabaseAdmin.from("reminders").insert({ ...base, profile_id: profile.id, last_sent_on: initialLastSent(d.min, now) }));
  }
  if (error) {
    if (error.code === "23505") return r.duplicate;
    throw new Error(`reminder save: ${error.message}`);
  }
  const text = d.edit
    ? `${r.updated}\n\n${r.place}: <b>${esc(shortPlace(loc, lang))}</b>\n${r.time}: <b>${fmtMinute(d.min)}</b>\n${r.repeat}: <b>${esc(repeatLabel(d.mask, lang))}</b>`
    : r.saved(esc(shortPlace(loc, lang)), fmtMinute(d.min), esc(repeatLabel(d.mask, lang)));
  await edit(chatId, messageId, `${text}\n\n<i>${r.tz}</i>`, {
    reply_markup: { inline_keyboard: [[{ text: r.myReminders, callback_data: "rm:home" }]] },
  });
  return undefined;
}

// ---------- callbacks ----------
export async function handleReminderCallback(cb: TgCallback, profile: Profile, chatId: number, messageId?: number): Promise<string | undefined> {
  const lang = langOf(profile);
  const r = T[lang].rem;
  const [, action = "", arg = "", draftRaw] = (cb.data ?? "").split(":");
  const d = decodeDraft(draftRaw);

  switch (action) {
    case "home":
      await clearState(cb.from.id);
      await showReminderHome(chatId, profile, messageId);
      return;
    case "new": {
      const list = await listReminders(profile.id);
      if (list.length >= MAX_REMINDERS) return r.limit(MAX_REMINDERS);
      await showIntro(chatId, lang, { ...EMPTY_DRAFT }, messageId);
      return;
    }
    case "edit":
    case "del": {
      const list = await listReminders(profile.id);
      const only = list.length === 1 ? list[0] : undefined;
      if (only && action === "edit") {
        await showSummary(chatId, lang, { loc: only.location_id, min: only.minute_of_day, mask: daysToMask(only.selected_days), edit: only.id }, messageId);
        return;
      }
      await showPicker(chatId, profile, action, messageId);
      return;
    }
    case "e": {
      const x = await ownReminder(profile.id, Number(arg));
      if (!x) return r.notFound;
      await showSummary(chatId, lang, { loc: x.location_id, min: x.minute_of_day, mask: daysToMask(x.selected_days), edit: x.id }, messageId);
      return;
    }
    case "d": {
      const x = await ownReminder(profile.id, Number(arg));
      if (!x) return r.notFound;
      await edit(chatId, messageId, `${r.delConfirm}\n\n${reminderLine(x, 0, lang).replace(/^1\.\s*/, "")}`, {
        reply_markup: {
          inline_keyboard: [
            [{ text: r.yesDel, callback_data: `rm:dd:${x.id}` }],
            [{ text: T[lang].back, callback_data: "rm:home" }],
          ],
        },
      });
      return;
    }
    case "dd": {
      const id = Number(arg);
      const { data } = await supabaseAdmin.from("reminders").delete().eq("id", id).eq("profile_id", profile.id).select("id");
      if (!data?.length) return r.notFound;
      await edit(chatId, messageId, r.deleted, { reply_markup: { inline_keyboard: [[{ text: r.myReminders, callback_data: "rm:home" }]] } });
      return;
    }
    case "x":
      await clearState(cb.from.id);
      await edit(chatId, messageId, T[lang].cancelled);
      return;
    case "regs":
      await showRegionsStep(chatId, lang, d, messageId);
      return;
    case "reg": {
      const [rid, page] = arg.split(".").map(Number);
      await showDistrictsStep(chatId, lang, d, rid ?? 0, page || 0, messageId);
      return;
    }
    case "loc": {
      const loc = await getLocation(Number(arg));
      if (!loc?.is_available) return T[lang].unavailable;
      await goNext(chatId, lang, { ...d, loc: loc.id }, messageId);
      return T[lang].selected(nameIn(loc, lang) ?? "");
    }
    case "time":
      await showTimeStep(chatId, lang, d, messageId);
      return;
    case "hours":
      await showHours(chatId, lang, d, messageId);
      return;
    case "type":
      await setState(cb.from.id, "rem_time", { draft: encodeDraft(d) });
      await edit(chatId, messageId, `${header(lang, 2)}\n\n${r.typeTime}`, {
        reply_markup: { inline_keyboard: [[{ text: T[lang].back, callback_data: rmCb("hours", "", d) }, { text: T[lang].cancel, callback_data: CANCEL }]] },
      });
      return;
    case "min": {
      const m = Number(arg);
      if (!Number.isInteger(m) || m < 0 || m > 1439) return r.badTime.replace(/<[^>]+>/g, "");
      await goNext(chatId, lang, { ...d, min: m }, messageId);
      return;
    }
    case "days":
      await showDaysStep(chatId, lang, d, messageId);
      return;
    case "pick": {
      const mask = Number(arg) & ALL_DAYS;
      await showDayPicker(chatId, lang, d, mask, messageId);
      return;
    }
    case "rep": {
      const mask = Number(arg) & ALL_DAYS;
      if (!mask) return r.needDay;
      await goNext(chatId, lang, { ...d, mask }, messageId);
      return;
    }
    case "sum":
      await goNext(chatId, lang, d, messageId);
      return;
    case "chg":
      await showChange(chatId, lang, d, messageId);
      return;
    case "ok":
      return save(chatId, profile, d, messageId);
    default:
      return T[lang].outdated;
  }
}

/** The user typed a time ("07:30") after choosing "✏️ Boshqa vaqt". */
export async function handleReminderTimeText(msg: TgMessage, profile: Profile, state: BotState) {
  const lang = langOf(profile);
  const d = decodeDraft(String(state.data["draft"] ?? ""));
  const minute = parseTime(msg.text ?? "");
  if (minute === null) {
    await setState(profile.telegram_id, "rem_time", { draft: encodeDraft(d) });
    await send(msg.chat.id, T[lang].rem.badTime, {
      reply_markup: { inline_keyboard: [[{ text: T[lang].cancel, callback_data: CANCEL }]] },
    });
    return;
  }
  await clearState(profile.telegram_id);
  await goNext(msg.chat.id, lang, { ...d, min: minute });
}
