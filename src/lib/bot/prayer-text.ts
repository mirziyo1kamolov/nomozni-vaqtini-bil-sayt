import { shortDate, weekdayName, type Lang } from "./i18n";
import { DISPLAY_PRAYER_KEYS, PRAYER_KEYS, type DisplayPrayerKey, type PrayerData, type PrayerKey, type PrayerPeriod } from "@/lib/prayer/types";
import { esc } from "./weather-text";

export const PRAYER_NAME: Record<Lang, Record<DisplayPrayerKey, string>> = {
  uz: { bomdod: "Bomdod", quyosh: "Quyosh", peshin: "Peshin", asr: "Asr", shom: "Shom", xufton: "Xufton" },
  ru: { bomdod: "Фаджр", quyosh: "Восход", peshin: "Зухр", asr: "Аср", shom: "Магриб", xufton: "Иша" },
  en: { bomdod: "Fajr", quyosh: "Sunrise", peshin: "Dhuhr", asr: "Asr", shom: "Maghrib", xufton: "Isha" },
};

const ICON: Record<DisplayPrayerKey, string> = { bomdod: "🌙", quyosh: "🌅", peshin: "☀️", asr: "🌤", shom: "🌇", xufton: "🌙" };

const TEXT = {
  uz: {
    title: "NAMOZ VAQTLARI", today: "Bugun", week: "Bir hafta", month: "Bir oy", current: "Hozirgi namoz", next: "Keyingi namoz",
    source: "Manba", stale: "Manba vaqtincha javob bermadi; oxirgi saqlangan jadval ko‘rsatilmoqda.", page: "Sahifa",
    reminderTitle: "NAMOZ ESLATMASI", now: "Namoz vaqti kirdi.", before: (n: number) => `Namozga ${n} daqiqa qoldi.`, at: "Namoz vaqtida",
  },
  ru: {
    title: "ВРЕМЕНА НАМАЗА", today: "Сегодня", week: "Неделя", month: "Месяц", current: "Текущий намаз", next: "Следующий намаз",
    source: "Источник", stale: "Источник временно недоступен; показано последнее сохранённое расписание.", page: "Страница",
    reminderTitle: "НАПОМИНАНИЕ О НАМАЗЕ", now: "Наступило время намаза.", before: (n: number) => `До намаза ${n} мин.`, at: "Во время намаза",
  },
  en: {
    title: "PRAYER TIMES", today: "Today", week: "One week", month: "One month", current: "Current prayer", next: "Next prayer",
    source: "Source", stale: "The source is temporarily unavailable; the last saved schedule is shown.", page: "Page",
    reminderTitle: "PRAYER REMINDER", now: "It is time for prayer.", before: (n: number) => `${n} minutes until prayer.`, at: "At prayer time",
  },
} as const;

function heading(data: PrayerData, lang: Lang, period: PrayerPeriod, placeName: string) {
  const t = TEXT[lang];
  const actualRegion = data.regionName.toLocaleLowerCase() !== placeName.toLocaleLowerCase() ? `\n🗺 ${esc(data.regionName)}` : "";
  return [`🕌 <b>${t.title}</b>`, `📍 <b>${esc(placeName)}</b>${actualRegion}`, `<b>${t[period]}</b> · ${shortDate(data.date, lang)}`];
}

function footer(data: PrayerData, lang: Lang) {
  const lines = ["", `🔗 ${TEXT[lang].source}: <a href="${data.sourceUrl}">namoz-vaqti.uz</a>`];
  if (data.stale) lines.push(`⚠️ <i>${TEXT[lang].stale}</i>`);
  return lines;
}

export function buildPrayerToday(data: PrayerData, lang: Lang, placeName: string): string {
  const lines = heading(data, lang, "today", placeName);
  lines.push("");
  for (const key of DISPLAY_PRAYER_KEYS) lines.push(`${ICON[key]} ${PRAYER_NAME[lang][key]}: <b><code>${data.times[key]}</code></b>`);
  if (data.current) lines.push("", `✅ ${TEXT[lang].current}: <b>${esc(data.current.label)}</b> · ${data.current.start}–${data.current.end}`);
  if (data.next) lines.push(`⏭ ${TEXT[lang].next}: <b>${esc(data.next.label)}</b> · ${data.next.time}`);
  lines.push(...footer(data, lang));
  return lines.join("\n");
}

export const PRAYER_PERIOD_PAGE_SIZE = 7;
export function prayerPeriodPages(data: PrayerData): number {
  return Math.max(1, Math.ceil(data.days.length / PRAYER_PERIOD_PAGE_SIZE));
}

export function buildPrayerPeriod(data: PrayerData, lang: Lang, period: Exclude<PrayerPeriod, "today">, placeName: string, page: number): string {
  const pages = prayerPeriodPages(data);
  const safePage = Math.min(Math.max(0, page), pages - 1);
  const days = data.days.slice(safePage * PRAYER_PERIOD_PAGE_SIZE, (safePage + 1) * PRAYER_PERIOD_PAGE_SIZE);
  const lines = heading(data, lang, period, placeName);
  lines.push("");
  for (const day of days) {
    lines.push(`📅 <b>${weekdayName(day.date, lang)}, ${shortDate(day.date, lang)}</b>`);
    lines.push(`🌙 ${PRAYER_NAME[lang].bomdod} <code>${day.times.bomdod}</code> · 🌅 ${PRAYER_NAME[lang].quyosh} <code>${day.times.quyosh}</code>`);
    lines.push(`☀️ ${PRAYER_NAME[lang].peshin} <code>${day.times.peshin}</code> · 🌤 ${PRAYER_NAME[lang].asr} <code>${day.times.asr}</code>`);
    lines.push(`🌇 ${PRAYER_NAME[lang].shom} <code>${day.times.shom}</code> · 🌙 ${PRAYER_NAME[lang].xufton} <code>${day.times.xufton}</code>`, "");
  }
  if (pages > 1) lines.push(`📄 ${TEXT[lang].page}: ${safePage + 1}/${pages}`);
  lines.push(...footer(data, lang));
  return lines.join("\n");
}

export function buildPrayerReminder(data: PrayerData, key: PrayerKey, lang: Lang, offsetMinutes: number, placeName: string): string {
  const name = PRAYER_NAME[lang][key];
  return [
    `🔔 <b>${TEXT[lang].reminderTitle}</b>`,
    "",
    `${ICON[key]} <b>${name}: ${data.times[key]}</b>`,
    `📍 ${esc(placeName)}`,
    "",
    offsetMinutes > 0 ? TEXT[lang].before(offsetMinutes) : TEXT[lang].now,
    ...footer(data, lang),
  ].join("\n");
}

export function prayerSettingsSummary(data: PrayerData, enabled: Record<PrayerKey, boolean>, lang: Lang): string {
  return PRAYER_KEYS.map((key) => `${enabled[key] ? "✅" : "◽️"} ${PRAYER_NAME[lang][key]} · ${data.times[key]}`).join("\n");
}

export const PRAYER_UI = {
  uz: {
    settingsTitle: "NAMOZ ESLATMALARI", settingsHint: "Har bir namozni alohida yoqing va xabar vaqtini tanlang.", enabled: "yoqildi", disabled: "o‘chirildi",
    atTime: "Vaqti oʻzi", before: (n: number) => `${n} daqiqa oldin`, offset: "⏱ Xabar vaqti", offsetTitle: "Qachon xabar yuboray?",
    enableAll: "✅ Barchasini yoqish", disableAll: "🔕 Barchasini oʻchirish", backTimes: "🕌 Namoz vaqtlari", saved: "Sozlama saqlandi",
    today: "🕌 Bugun", week: "📅 7 kunlik", month: "🗓 30 kunlik", weather: "🌤 Ob-havo", refresh: "🔄 Yangilash", change: "📍 Hududni almashtirish",
    unavailable: "Bu hudud uchun namoz jadvali topilmadi. Viloyat jadvalini ham topa olmadim.", error: "Namoz manbasi bilan bogʻlanib boʻlmadi. Keyinroq urinib koʻring.",
  },
  ru: {
    settingsTitle: "НАПОМИНАНИЯ НАМАЗА", settingsHint: "Включайте каждый намаз отдельно и выбирайте время уведомления.", enabled: "включено", disabled: "выключено",
    atTime: "Во время намаза", before: (n: number) => `За ${n} минут`, offset: "⏱ Время уведомления", offsetTitle: "Когда отправить уведомление?",
    enableAll: "✅ Включить все", disableAll: "🔕 Выключить все", backTimes: "🕌 Время намаза", saved: "Настройка сохранена",
    today: "🕌 Сегодня", week: "📅 7 дней", month: "🗓 30 дней", weather: "🌤 Погода", refresh: "🔄 Обновить", change: "📍 Сменить район",
    unavailable: "Расписание для этого района не найдено.", error: "Не удалось связаться с источником расписания. Попробуйте позже.",
  },
  en: {
    settingsTitle: "PRAYER REMINDERS", settingsHint: "Toggle each prayer separately and choose when to be notified.", enabled: "enabled", disabled: "disabled",
    atTime: "At prayer time", before: (n: number) => `${n} minutes before`, offset: "⏱ Notification time", offsetTitle: "When should I notify you?",
    enableAll: "✅ Enable all", disableAll: "🔕 Disable all", backTimes: "🕌 Prayer times", saved: "Setting saved",
    today: "🕌 Today", week: "📅 7 days", month: "🗓 30 days", weather: "🌤 Weather", refresh: "🔄 Refresh", change: "📍 Change location",
    unavailable: "No prayer schedule was found for this location.", error: "Could not reach the prayer-time source. Please try again later.",
  },
} as const;

export function prayerOffsetLabel(lang: Lang, minutes: number): string {
  return minutes > 0 ? PRAYER_UI[lang].before(minutes) : PRAYER_UI[lang].atTime;
}
