// Bot texts in every supported language. Pure module: no server imports, safe to unit-test.
// Every user-facing bot string lives here so the three languages stay in step.
import type { IconKey } from "@/lib/weather/types";

export const LANGS = ["uz", "ru", "en"] as const;
export type Lang = (typeof LANGS)[number];

/** Order the language buttons are shown in. */
export const LANG_ORDER: Lang[] = ["uz", "en", "ru"];

export const LANG_LABEL: Record<Lang, string> = {
  uz: "🇺🇿 Oʻzbekcha",
  ru: "🇷🇺 Русский",
  en: "🇬🇧 English",
};

export const BOT_NAME = "Namoz Vaqti Pro";

export function asLang(v: string | null | undefined): Lang {
  return (LANGS as readonly string[]).includes(v ?? "") ? (v as Lang) : "uz";
}

/** Guess a language from Telegram's language_code (used only before the user picks one). */
export function guessLang(code: string | null | undefined): Lang {
  const c = (code ?? "").toLowerCase();
  if (c.startsWith("ru") || c.startsWith("kk") || c.startsWith("ky") || c.startsWith("tg")) return "ru";
  if (c.startsWith("uz")) return "uz";
  if (c.startsWith("en")) return "en";
  return "uz";
}

/** Maps a language button label (any apostrophe style) back to its language. */
export function langFromLabel(text: string): Lang | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  if (t.includes("zbekcha") || t === "uz") return "uz";
  if (t.includes("русский") || t === "ru") return "ru";
  if (t.includes("english") || t === "en") return "en";
  return null;
}

/** First screen of a brand-new user: shown in all three languages because no language is known yet. */
export const WELCOME_PICK = [
  `🕌 <b>${BOT_NAME}</b> botiga xush kelibsiz!`,
  "Botdan foydalanish uchun tilni tanlang:",
  "",
  "🇬🇧 Welcome! Please choose your language.",
  "🇷🇺 Добро пожаловать! Выберите язык.",
].join("\n");

export type RepeatType = "daily" | "weekdays" | "weekends" | "custom";

type Dict = {
  menu: { prayer: string; prayerReminder: string; weather: string; location: string; reminder: string; forecast: string; support: string; language: string; admin: string };
  chooseLanguage: string;
  languageSaved: string;
  welcome: (name: string) => string;
  mainMenu: string;
  cancel: string;
  back: string;
  cancelled: string;
  outdated: string;
  error: string;
  chooseRegion: string;
  chooseDistrict: (region: string) => string;
  currentPlaceBtn: (name: string) => string;
  selected: (name: string) => string;
  noLocation: string;
  pickLocationBtn: string;
  unavailable: string;
  sourceError: string;
  notFound: string;
  btn: { daily: string; hourly: string; refresh: string; changePlace: string; current: string };
  w: {
    feels: string;
    min: string;
    max: string;
    humidity: string;
    wind: string;
    pressure: string;
    pressureUnit: string;
    precipChance: string;
    precip: string;
    air: string;
    sunrise: string;
    sunset: string;
    updated: string;
    source: string;
    stale: string;
    dailyTitle: string;
    hourlyTitle: string;
    noHourly: string;
    noDaily: string;
    today: string;
    tomorrow: string;
    ms: string;
    forecastUpdated: string;
    nearby: string;
    todayWeather: string;
    tomorrowWeather: string;
  };
  forecast: { prompt: string; daily: string; hourly: string };
  rem: {
    setupTitle: string;
    askPlace: string;
    pickPlace: string;
    step: (n: number) => string;
    askTime: string;
    morning: string;
    evening: string;
    custom: string;
    pickHour: string;
    otherTime: string;
    typeTime: string;
    badTime: string;
    askDays: string;
    everyDay: string;
    weekdays: string;
    weekends: string;
    customDays: string;
    pickDays: string;
    done: string;
    needDay: string;
    summaryTitle: string;
    place: string;
    time: string;
    repeat: string;
    language: string;
    confirmQ: string;
    saveQ: string;
    confirm: string;
    save: string;
    change: string;
    changeWhat: string;
    changePlace: string;
    changeTime: string;
    changeDays: string;
    saved: (place: string, time: string, repeat: string) => string;
    updated: string;
    duplicate: string;
    limit: (n: number) => string;
    listTitle: string;
    active: string;
    add: string;
    edit: string;
    del: string;
    myReminders: string;
    pickEdit: string;
    pickDel: string;
    delConfirm: string;
    yesDel: string;
    deleted: string;
    notFound: string;
    tz: string;
    goodMorning: string;
    goodDay: string;
    goodEvening: string;
    repeatLabel: Record<Exclude<RepeatType, "custom">, string>;
    weekdayShort: string[]; // ISO order: Monday first
  };
  help: string;
  fallback: string;
  found: string;
  banned: string;
  support: {
    prompt: string;
    sent: string;
    cancel: string;
    cancelled: string;
    reply: string;
    empty: string;
  };
};

const uz: Dict = {
  menu: {
    prayer: "🕌 Namoz vaqtlari",
    prayerReminder: "🔔 Namoz eslatmalari",
    weather: "🌤 Ob-havo",
    location: "📍 Hudud tanlash",
    reminder: "⏰ Ob-havo eslatmasi",
    forecast: "📊 Prognoz",
    support: "✉️ Adminga yozish",
    language: "🌐 Tilni oʻzgartirish",
    admin: "👑 Admin panel",
  },
  chooseLanguage: "🌐 Tilni tanlang:",
  languageSaved: "✅ Til saqlandi: Oʻzbekcha",
  welcome: (n) =>
    `Assalomu alaykum, <b>${n}</b>! 🕌\n\n<b>${BOT_NAME}</b> — hududingiz uchun aniq namoz vaqtlari, har namozga alohida eslatmalar hamda ob-havo va prognoz.`,
  mainMenu: "🏠 Kerakli boʻlimni pastdagi menyudan tanlang.",
  cancel: "❌ Bekor qilish",
  back: "◀️ Orqaga",
  cancelled: "❌ Bekor qilindi.",
  outdated: "Bu tugma eskirgan. Pastdagi menyudan foydalaning.",
  error: "⚠️ Xatolik yuz berdi. Birozdan keyin qayta urinib koʻring.",
  chooseRegion: "📍 <b>Hududni tanlang</b>\n\nAvval viloyatni, keyin tuman yoki shaharni tanlang.",
  chooseDistrict: (r) => `🗺 <b>${r}</b>\n\nTuman yoki shaharni tanlang:`,
  currentPlaceBtn: (n) => `🌤 ${n} — hozirgi ob-havo`,
  selected: (n) => `✅ ${n} tanlandi`,
  noLocation: "📍 Avval hududingizni tanlang.",
  pickLocationBtn: "📍 Hudud tanlash",
  unavailable: "Bu hudud uchun hozircha ob-havo maʼlumoti mavjud emas.",
  sourceError: "Ob-havo manbasi bilan bogʻlanib boʻlmadi. Birozdan keyin qayta urinib koʻring.",
  notFound: "Hudud topilmadi.",
  btn: { daily: "📅 Kunlik", hourly: "🕒 Soatlik", refresh: "🔄 Yangilash", changePlace: "📍 Hududni almashtirish", current: "🌤 Hozir" },
  w: {
    feels: "His qilinadi",
    min: "Minimal",
    max: "Maksimal",
    humidity: "Namlik",
    wind: "Shamol",
    pressure: "Bosim",
    pressureUnit: "mm sim. ust.",
    precipChance: "Yogʻingarchilik ehtimoli",
    precip: "Yogʻingarchilik",
    air: "Havo sifati",
    sunrise: "Quyosh chiqishi",
    sunset: "Quyosh botishi",
    updated: "Yangilangan",
    source: "Manba",
    stale: "Eski maʼlumot — manba vaqtincha javob bermadi.",
    dailyTitle: "KUNLIK PROGNOZ",
    hourlyTitle: "SOATLIK PROGNOZ",
    noHourly: "Soatlik prognoz hozircha mavjud emas.",
    noDaily: "Kunlik prognoz hozircha mavjud emas.",
    today: "Bugun",
    tomorrow: "Ertaga",
    ms: "m/s",
    forecastUpdated: "Prognoz yangilandi",
    nearby: "Eng yaqin kuzatuv nuqtasi",
    todayWeather: "Bugungi ob-havo",
    tomorrowWeather: "Ertangi ob-havo",
  },
  forecast: {
    prompt: "📊 Ob-havo prognozini koʻrish uchun turini tanlang.",
    daily: "📅 Kunlik prognoz",
    hourly: "🕒 Soatlik prognoz",
  },
  rem: {
    setupTitle: "🔔 <b>Kunlik ob-havo eslatmasini sozlash</b>",
    askPlace: "Bildirishnoma qaysi hudud uchun yuborilsin?",
    pickPlace: "📍 Hudud tanlash",
    step: (n) => `Qadam ${n}/4`,
    askTime: "🔔 Bildirishnoma vaqtini tanlang:",
    morning: "🌅 Ertalab (07:00)",
    evening: "🌙 Kechqurun (20:00)",
    custom: "⚙️ Oʻzim vaqt belgilayman",
    pickHour: "⏰ Soatni tanlang:",
    otherTime: "✏️ Boshqa vaqt",
    typeTime: "✏️ Vaqtni <b>HH:MM</b> koʻrinishida yozib yuboring.\nMasalan: <code>07:30</code>\n\n<i>Vaqt Toshkent vaqti boʻyicha.</i>",
    badTime: "⚠️ Notoʻgʻri vaqt. <b>HH:MM</b> koʻrinishida yozing, masalan <code>07:30</code> (00:00 – 23:59).",
    askDays: "📅 Eslatma qaysi kunlari yuborilsin?",
    everyDay: "📅 Har kuni",
    weekdays: "📆 Faqat ish kunlari",
    weekends: "📆 Dam olish kunlari",
    customDays: "⚙️ Kunlarni oʻzim tanlayman",
    pickDays: "📅 Kunlarni belgilang, soʻng «✅ Tayyor» tugmasini bosing:",
    done: "✅ Tayyor",
    needDay: "Kamida bitta kunni tanlang",
    summaryTitle: "🔔 <b>Eslatma sozlamalari</b>",
    place: "📍 Hudud",
    time: "⏰ Vaqt",
    repeat: "📅 Takrorlanish",
    language: "🌐 Til",
    confirmQ: "Bildirishnomani yoqishni tasdiqlaysizmi?",
    saveQ: "Oʻzgarishlarni saqlaysizmi?",
    confirm: "✅ Tasdiqlash",
    save: "💾 Saqlash",
    change: "✏️ Oʻzgartirish",
    changeWhat: "✏️ Nimani oʻzgartiramiz?",
    changePlace: "📍 Hudud",
    changeTime: "⏰ Vaqt",
    changeDays: "📅 Kunlar",
    saved: (p, t, r) => `✅ <b>Eslatma yoqildi!</b>\n\n${r} soat <b>${t}</b> da <b>${p}</b> ob-havosini yuboraman.`,
    updated: "✅ Eslatma yangilandi.",
    duplicate: "Bu hudud va vaqt uchun eslatma allaqachon bor.",
    limit: (n) => `Koʻpi bilan ${n} ta eslatma qoʻshish mumkin.`,
    listTitle: "🔔 <b>Mening eslatmalarim</b>",
    active: "🟢 Faol",
    add: "➕ Yangi eslatma",
    edit: "✏️ Eslatmani oʻzgartirish",
    del: "🔕 Eslatmani oʻchirish",
    myReminders: "🔔 Mening eslatmalarim",
    pickEdit: "✏️ Qaysi eslatmani oʻzgartiramiz?",
    pickDel: "🔕 Qaysi eslatmani oʻchiramiz?",
    delConfirm: "Ushbu eslatma oʻchirilsinmi?",
    yesDel: "🗑 Ha, oʻchirish",
    deleted: "🔕 Eslatma oʻchirildi. Endi u yuborilmaydi.",
    notFound: "Eslatma topilmadi.",
    tz: "Vaqt Toshkent vaqti boʻyicha.",
    goodMorning: "🌅 <b>Xayrli tong!</b>",
    goodDay: "☀️ <b>Xayrli kun!</b>",
    goodEvening: "🌙 <b>Xayrli kech!</b>",
    repeatLabel: { daily: "Har kuni", weekdays: "Ish kunlari (Du–Ju)", weekends: "Dam olish kunlari (Sh–Ya)" },
    weekdayShort: ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"],
  },
  help: [
    `🌤 <b>${BOT_NAME}</b> — Oʻzbekiston boʻyicha tuman va shaharlar ob-havosi.`,
    "",
    "📍 <b>Hudud tanlash</b> — viloyat va tumanni tanlang, hozirgi ob-havo chiqadi.",
    "🔔 <b>Eslatma qoʻshish</b> — har kuni belgilangan vaqtda ob-havo yuboriladi.",
    "📊 <b>Prognoz</b> — kunlik va soatlik prognoz.",
    "✉️ <b>Adminga yozish</b> — savol yoki taklif yuboring.",
    "🌐 <b>Tilni oʻzgartirish</b> — Oʻzbekcha, English, Русский.",
    "",
    "Shahar nomini yozib ham qidirishingiz mumkin.",
  ].join("\n"),
  fallback: "Kerakli boʻlimni pastdagi menyudan tanlang yoki shahar nomini yozing.",
  found: "🔎 Topilgan hududlar:",
  banned: "⛔ Siz botdan foydalanish huquqidan mahrum qilingansiz.",
  support: {
    prompt: "✉️ <b>Adminga xabar yuborish boʻlimi.</b>\n\nSavol, taklif yoki muammongizni yozib yuboring.",
    sent: "✅ Xabaringiz adminga muvaffaqiyatli yuborildi. Javob shu yerga keladi.",
    cancel: "❌ Bekor qilish",
    cancelled: "❌ Bekor qilindi.",
    reply: "📩 <b>Admin javobi:</b>",
    empty: "Iltimos, xabaringizni yozib yuboring.",
  },
};

const ru: Dict = {
  menu: {
    prayer: "🕌 Время намаза",
    prayerReminder: "🔔 Напоминания намаза",
    weather: "🌤 Погода",
    location: "📍 Выбрать район",
    reminder: "⏰ Напоминание погоды",
    forecast: "📊 Прогноз",
    support: "✉️ Написать админу",
    language: "🌐 Сменить язык",
    admin: "👑 Админ-панель",
  },
  chooseLanguage: "🌐 Выберите язык:",
  languageSaved: "✅ Язык сохранён: Русский",
  welcome: (n) =>
    `Здравствуйте, <b>${n}</b>! 🕌\n\n<b>${BOT_NAME}</b> — точное время намаза для вашего района, отдельные напоминания для каждого намаза, погода и прогноз.`,
  mainMenu: "🏠 Выберите нужный раздел в меню ниже.",
  cancel: "❌ Отмена",
  back: "◀️ Назад",
  cancelled: "❌ Отменено.",
  outdated: "Эта кнопка устарела. Воспользуйтесь меню ниже.",
  error: "⚠️ Произошла ошибка. Попробуйте чуть позже.",
  chooseRegion: "📍 <b>Выберите регион</b>\n\nСначала область, затем район или город.",
  chooseDistrict: (r) => `🗺 <b>${r}</b>\n\nВыберите район или город:`,
  currentPlaceBtn: (n) => `🌤 ${n} — погода сейчас`,
  selected: (n) => `✅ Выбрано: ${n}`,
  noLocation: "📍 Сначала выберите ваш район.",
  pickLocationBtn: "📍 Выбрать район",
  unavailable: "Для этого района пока нет данных о погоде.",
  sourceError: "Не удалось связаться с источником погоды. Попробуйте чуть позже.",
  notFound: "Район не найден.",
  btn: { daily: "📅 По дням", hourly: "🕒 По часам", refresh: "🔄 Обновить", changePlace: "📍 Сменить район", current: "🌤 Сейчас" },
  w: {
    feels: "Ощущается как",
    min: "Минимум",
    max: "Максимум",
    humidity: "Влажность",
    wind: "Ветер",
    pressure: "Давление",
    pressureUnit: "мм рт. ст.",
    precipChance: "Вероятность осадков",
    precip: "Осадки",
    air: "Качество воздуха",
    sunrise: "Восход солнца",
    sunset: "Закат солнца",
    updated: "Обновлено",
    source: "Источник",
    stale: "Устаревшие данные — источник временно не ответил.",
    dailyTitle: "ПРОГНОЗ ПО ДНЯМ",
    hourlyTitle: "ПОЧАСОВОЙ ПРОГНОЗ",
    noHourly: "Почасовой прогноз пока недоступен.",
    noDaily: "Прогноз по дням пока недоступен.",
    today: "Сегодня",
    tomorrow: "Завтра",
    ms: "м/с",
    forecastUpdated: "Прогноз обновлён",
    nearby: "Ближайшая точка наблюдения",
    todayWeather: "Погода на сегодня",
    tomorrowWeather: "Погода на завтра",
  },
  forecast: {
    prompt: "📊 Выберите тип прогноза погоды.",
    daily: "📅 Прогноз по дням",
    hourly: "🕒 Почасовой прогноз",
  },
  rem: {
    setupTitle: "🔔 <b>Настройка ежедневного напоминания о погоде</b>",
    askPlace: "Для какого района присылать уведомление?",
    pickPlace: "📍 Выбрать район",
    step: (n) => `Шаг ${n}/4`,
    askTime: "🔔 Выберите время уведомления:",
    morning: "🌅 Утром (07:00)",
    evening: "🌙 Вечером (20:00)",
    custom: "⚙️ Указать своё время",
    pickHour: "⏰ Выберите час:",
    otherTime: "✏️ Другое время",
    typeTime: "✏️ Напишите время в формате <b>ЧЧ:ММ</b>.\nНапример: <code>07:30</code>\n\n<i>Время ташкентское.</i>",
    badTime: "⚠️ Неверное время. Напишите в формате <b>ЧЧ:ММ</b>, например <code>07:30</code> (00:00 – 23:59).",
    askDays: "📅 В какие дни присылать напоминание?",
    everyDay: "📅 Каждый день",
    weekdays: "📆 Только будни",
    weekends: "📆 Выходные",
    customDays: "⚙️ Выбрать дни",
    pickDays: "📅 Отметьте дни и нажмите «✅ Готово»:",
    done: "✅ Готово",
    needDay: "Выберите хотя бы один день",
    summaryTitle: "🔔 <b>Настройки напоминания</b>",
    place: "📍 Район",
    time: "⏰ Время",
    repeat: "📅 Повтор",
    language: "🌐 Язык",
    confirmQ: "Включить уведомление?",
    saveQ: "Сохранить изменения?",
    confirm: "✅ Подтвердить",
    save: "💾 Сохранить",
    change: "✏️ Изменить",
    changeWhat: "✏️ Что изменить?",
    changePlace: "📍 Район",
    changeTime: "⏰ Время",
    changeDays: "📅 Дни",
    saved: (p, t, r) => `✅ <b>Напоминание включено!</b>\n\n${r} в <b>${t}</b> пришлю погоду: <b>${p}</b>.`,
    updated: "✅ Напоминание обновлено.",
    duplicate: "Напоминание на этот район и время уже есть.",
    limit: (n) => `Можно добавить не больше ${n} напоминаний.`,
    listTitle: "🔔 <b>Мои напоминания</b>",
    active: "🟢 Активно",
    add: "➕ Новое напоминание",
    edit: "✏️ Изменить напоминание",
    del: "🔕 Удалить напоминание",
    myReminders: "🔔 Мои напоминания",
    pickEdit: "✏️ Какое напоминание изменить?",
    pickDel: "🔕 Какое напоминание удалить?",
    delConfirm: "Удалить это напоминание?",
    yesDel: "🗑 Да, удалить",
    deleted: "🔕 Напоминание удалено. Оно больше не будет приходить.",
    notFound: "Напоминание не найдено.",
    tz: "Время ташкентское.",
    goodMorning: "🌅 <b>Доброе утро!</b>",
    goodDay: "☀️ <b>Добрый день!</b>",
    goodEvening: "🌙 <b>Добрый вечер!</b>",
    repeatLabel: { daily: "Каждый день", weekdays: "По будням (Пн–Пт)", weekends: "По выходным (Сб–Вс)" },
    weekdayShort: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
  },
  help: [
    `🌤 <b>${BOT_NAME}</b> — погода по районам и городам Узбекистана.`,
    "",
    "📍 <b>Выбрать район</b> — область и район, сразу покажу погоду.",
    "🔔 <b>Добавить напоминание</b> — погода каждый день в выбранное время.",
    "📊 <b>Прогноз</b> — по дням и по часам.",
    "✉️ <b>Написать админу</b> — вопрос или предложение.",
    "🌐 <b>Сменить язык</b> — Oʻzbekcha, English, Русский.",
    "",
    "Можно просто написать название города.",
  ].join("\n"),
  fallback: "Выберите раздел в меню ниже или напишите название города.",
  found: "🔎 Найденные районы:",
  banned: "⛔ Вам ограничен доступ к боту.",
  support: {
    prompt: "✉️ <b>Сообщение администратору.</b>\n\nНапишите ваш вопрос, предложение или проблему.",
    sent: "✅ Ваше сообщение успешно отправлено администратору. Ответ придёт сюда.",
    cancel: "❌ Отмена",
    cancelled: "❌ Отменено.",
    reply: "📩 <b>Ответ администратора:</b>",
    empty: "Пожалуйста, напишите ваше сообщение.",
  },
};

const en: Dict = {
  menu: {
    prayer: "🕌 Prayer times",
    prayerReminder: "🔔 Prayer reminders",
    weather: "🌤 Weather",
    location: "📍 Choose location",
    reminder: "⏰ Weather reminder",
    forecast: "📊 Forecast",
    support: "✉️ Message admin",
    language: "🌐 Change language",
    admin: "👑 Admin panel",
  },
  chooseLanguage: "🌐 Choose a language:",
  languageSaved: "✅ Language saved: English",
  welcome: (n) =>
    `Hello, <b>${n}</b>! 🕌\n\n<b>${BOT_NAME}</b> — accurate prayer times for your location, individual prayer reminders, weather and forecasts.`,
  mainMenu: "🏠 Pick a section from the menu below.",
  cancel: "❌ Cancel",
  back: "◀️ Back",
  cancelled: "❌ Cancelled.",
  outdated: "This button is outdated. Please use the menu below.",
  error: "⚠️ Something went wrong. Please try again shortly.",
  chooseRegion: "📍 <b>Choose a region</b>\n\nPick a region first, then a district or city.",
  chooseDistrict: (r) => `🗺 <b>${r}</b>\n\nChoose a district or city:`,
  currentPlaceBtn: (n) => `🌤 ${n} — weather now`,
  selected: (n) => `✅ ${n} selected`,
  noLocation: "📍 Please choose your location first.",
  pickLocationBtn: "📍 Choose location",
  unavailable: "No weather data is available for this place yet.",
  sourceError: "Couldn't reach the weather source. Please try again shortly.",
  notFound: "Location not found.",
  btn: { daily: "📅 Daily", hourly: "🕒 Hourly", refresh: "🔄 Refresh", changePlace: "📍 Change location", current: "🌤 Now" },
  w: {
    feels: "Feels like",
    min: "Minimum",
    max: "Maximum",
    humidity: "Humidity",
    wind: "Wind",
    pressure: "Pressure",
    pressureUnit: "mmHg",
    precipChance: "Chance of precipitation",
    precip: "Precipitation",
    air: "Air quality",
    sunrise: "Sunrise",
    sunset: "Sunset",
    updated: "Updated",
    source: "Source",
    stale: "Old data — the source didn't respond.",
    dailyTitle: "DAILY FORECAST",
    hourlyTitle: "HOURLY FORECAST",
    noHourly: "Hourly forecast is not available yet.",
    noDaily: "Daily forecast is not available yet.",
    today: "Today",
    tomorrow: "Tomorrow",
    ms: "m/s",
    forecastUpdated: "Forecast updated",
    nearby: "Nearest weather point",
    todayWeather: "Today's weather",
    tomorrowWeather: "Tomorrow's weather",
  },
  forecast: {
    prompt: "📊 Choose the type of weather forecast.",
    daily: "📅 Daily forecast",
    hourly: "🕒 Hourly forecast",
  },
  rem: {
    setupTitle: "🔔 <b>Daily weather reminder setup</b>",
    askPlace: "Which location should the reminder be for?",
    pickPlace: "📍 Choose location",
    step: (n) => `Step ${n}/4`,
    askTime: "🔔 Choose the reminder time:",
    morning: "🌅 Morning (07:00)",
    evening: "🌙 Evening (20:00)",
    custom: "⚙️ Set my own time",
    pickHour: "⏰ Choose the hour:",
    otherTime: "✏️ Other time",
    typeTime: "✏️ Send the time as <b>HH:MM</b>.\nFor example: <code>07:30</code>\n\n<i>Times are Tashkent time.</i>",
    badTime: "⚠️ Invalid time. Use <b>HH:MM</b>, for example <code>07:30</code> (00:00 – 23:59).",
    askDays: "📅 On which days should it be sent?",
    everyDay: "📅 Every day",
    weekdays: "📆 Weekdays only",
    weekends: "📆 Weekends",
    customDays: "⚙️ Choose days",
    pickDays: "📅 Tick the days, then tap «✅ Done»:",
    done: "✅ Done",
    needDay: "Pick at least one day",
    summaryTitle: "🔔 <b>Reminder settings</b>",
    place: "📍 Location",
    time: "⏰ Time",
    repeat: "📅 Repeat",
    language: "🌐 Language",
    confirmQ: "Turn this reminder on?",
    saveQ: "Save the changes?",
    confirm: "✅ Confirm",
    save: "💾 Save",
    change: "✏️ Change",
    changeWhat: "✏️ What would you like to change?",
    changePlace: "📍 Location",
    changeTime: "⏰ Time",
    changeDays: "📅 Days",
    saved: (p, t, r) => `✅ <b>Reminder is on!</b>\n\n${r} at <b>${t}</b> I'll send the weather for <b>${p}</b>.`,
    updated: "✅ Reminder updated.",
    duplicate: "A reminder for this location and time already exists.",
    limit: (n) => `You can add up to ${n} reminders.`,
    listTitle: "🔔 <b>My reminders</b>",
    active: "🟢 Active",
    add: "➕ New reminder",
    edit: "✏️ Edit reminder",
    del: "🔕 Delete reminder",
    myReminders: "🔔 My reminders",
    pickEdit: "✏️ Which reminder do you want to edit?",
    pickDel: "🔕 Which reminder do you want to delete?",
    delConfirm: "Delete this reminder?",
    yesDel: "🗑 Yes, delete",
    deleted: "🔕 Reminder deleted. It won't be sent anymore.",
    notFound: "Reminder not found.",
    tz: "Times are Tashkent time.",
    goodMorning: "🌅 <b>Good morning!</b>",
    goodDay: "☀️ <b>Good afternoon!</b>",
    goodEvening: "🌙 <b>Good evening!</b>",
    repeatLabel: { daily: "Every day", weekdays: "Weekdays (Mon–Fri)", weekends: "Weekends (Sat–Sun)" },
    weekdayShort: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  },
  help: [
    `🌤 <b>${BOT_NAME}</b> — weather for districts and cities of Uzbekistan.`,
    "",
    "📍 <b>Choose location</b> — region, then district; the weather appears right away.",
    "🔔 <b>Add reminder</b> — get the weather every day at your time.",
    "📊 <b>Forecast</b> — daily and hourly.",
    "✉️ <b>Message admin</b> — questions or suggestions.",
    "🌐 <b>Change language</b> — Oʻzbekcha, English, Русский.",
    "",
    "You can also just type a city name.",
  ].join("\n"),
  fallback: "Pick a section from the menu below or type a city name.",
  found: "🔎 Matching places:",
  banned: "⛔ Your access to this bot has been restricted.",
  support: {
    prompt: "✉️ <b>Message the admin.</b>\n\nWrite your question, suggestion or problem.",
    sent: "✅ Your message was sent to the admin. The reply will arrive here.",
    cancel: "❌ Cancel",
    cancelled: "❌ Cancelled.",
    reply: "📩 <b>Admin reply:</b>",
    empty: "Please type your message.",
  },
};

export const T: Record<Lang, Dict> = { uz, ru, en };

/** Region buttons, in the order the brief lists them (by region slug). */
export const REGION_ORDER = [
  "andijon-viloyati",
  "buxoro-viloyati",
  "fargona-viloyati",
  "jizzax-viloyati",
  "namangan-viloyati",
  "navoiy-viloyati",
  "qashqadaryo-viloyati",
  "samarqand-viloyati",
  "sirdaryo-viloyati",
  "surxondaryo-viloyati",
  "toshkent-viloyati",
  "xorazm-viloyati",
  "toshkent-shahri",
  "qoraqalpogiston-respublikasi",
] as const;

export const REGION_SHORT: Record<Lang, Record<string, string>> = {
  uz: {
    "andijon-viloyati": "Andijon",
    "buxoro-viloyati": "Buxoro",
    "fargona-viloyati": "Fargʻona",
    "jizzax-viloyati": "Jizzax",
    "namangan-viloyati": "Namangan",
    "navoiy-viloyati": "Navoiy",
    "qashqadaryo-viloyati": "Qashqadaryo",
    "samarqand-viloyati": "Samarqand",
    "sirdaryo-viloyati": "Sirdaryo",
    "surxondaryo-viloyati": "Surxondaryo",
    "toshkent-viloyati": "Toshkent viloyati",
    "xorazm-viloyati": "Xorazm",
    "toshkent-shahri": "Toshkent shahri",
    "qoraqalpogiston-respublikasi": "Qoraqalpogʻiston",
  },
  ru: {
    "andijon-viloyati": "Андижан",
    "buxoro-viloyati": "Бухара",
    "fargona-viloyati": "Фергана",
    "jizzax-viloyati": "Джизак",
    "namangan-viloyati": "Наманган",
    "navoiy-viloyati": "Навои",
    "qashqadaryo-viloyati": "Кашкадарья",
    "samarqand-viloyati": "Самарканд",
    "sirdaryo-viloyati": "Сырдарья",
    "surxondaryo-viloyati": "Сурхандарья",
    "toshkent-viloyati": "Ташкентская обл.",
    "xorazm-viloyati": "Хорезм",
    "toshkent-shahri": "г. Ташкент",
    "qoraqalpogiston-respublikasi": "Каракалпакстан",
  },
  en: {
    "andijon-viloyati": "Andijan",
    "buxoro-viloyati": "Bukhara",
    "fargona-viloyati": "Fergana",
    "jizzax-viloyati": "Jizzakh",
    "namangan-viloyati": "Namangan",
    "navoiy-viloyati": "Navoi",
    "qashqadaryo-viloyati": "Kashkadarya",
    "samarqand-viloyati": "Samarkand",
    "sirdaryo-viloyati": "Syrdarya",
    "surxondaryo-viloyati": "Surkhandarya",
    "toshkent-viloyati": "Tashkent Region",
    "xorazm-viloyati": "Khorezm",
    "toshkent-shahri": "Tashkent City",
    "qoraqalpogiston-respublikasi": "Karakalpakstan",
  },
};

export const CONDITION: Record<Lang, Record<IconKey, string>> = {
  uz: {
    sun: "Ochiq osmon", moon: "Ochiq osmon", "cloud-sun": "Qisman bulutli", "cloud-moon": "Qisman bulutli",
    cloud: "Bulutli", clouds: "Qalin bulut", rain: "Yomgʻir", drizzle: "Shivalab yomgʻir", snow: "Qor",
    storm: "Momaqaldiroq", fog: "Tuman", wind: "Shamol", unknown: "—",
  },
  ru: {
    sun: "Ясно", moon: "Ясно", "cloud-sun": "Переменная облачность", "cloud-moon": "Переменная облачность",
    cloud: "Облачно", clouds: "Пасмурно", rain: "Дождь", drizzle: "Морось", snow: "Снег",
    storm: "Гроза", fog: "Туман", wind: "Ветрено", unknown: "—",
  },
  en: {
    sun: "Clear", moon: "Clear", "cloud-sun": "Partly cloudy", "cloud-moon": "Partly cloudy",
    cloud: "Cloudy", clouds: "Overcast", rain: "Rain", drizzle: "Drizzle", snow: "Snow",
    storm: "Thunderstorm", fog: "Fog", wind: "Windy", unknown: "—",
  },
};

export const AIR_LEVEL: Record<Lang, Record<string, string>> = {
  uz: { good: "Yaxshi", fair: "Qoniqarli", moderate: "Oʻrtacha", poor: "Yomon", "very-poor": "Juda yomon" },
  ru: { good: "Хорошее", fair: "Удовлетворительное", moderate: "Умеренное", poor: "Плохое", "very-poor": "Очень плохое" },
  en: { good: "Good", fair: "Fair", moderate: "Moderate", poor: "Poor", "very-poor": "Very poor" },
};

const LOCALE: Record<Lang, string> = { uz: "uz-UZ", ru: "ru-RU", en: "en-GB" };
const UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const UZ_WEEKDAYS = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];

/** "17-noyabr" / "17 ноября" / "17 November" from an ISO date. */
export function shortDate(iso: string, lang: Lang): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (lang === "uz") return `${d.getUTCDate()}-${UZ_MONTHS[d.getUTCMonth()]}`;
  return new Intl.DateTimeFormat(LOCALE[lang], { timeZone: "UTC", day: "numeric", month: "long" }).format(d);
}

/** "Seshanba" / "вторник" / "Tuesday" from an ISO date. */
export function weekdayName(iso: string, lang: Lang): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (lang === "uz") return UZ_WEEKDAYS[d.getUTCDay()] ?? "";
  const name = new Intl.DateTimeFormat(LOCALE[lang], { timeZone: "UTC", weekday: "long" }).format(d);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "Bugun — 17-noyabr", "Ertaga — 18-noyabr", "Payshanba — 19-noyabr". */
export function dayHeading(iso: string, todayIso: string, lang: Lang): string {
  const diff = Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86400_000);
  const name = diff === 0 ? T[lang].w.today : diff === 1 ? T[lang].w.tomorrow : weekdayName(iso, lang);
  return `${name} — ${shortDate(iso, lang)}`;
}

/** "17-noyabr, 14:05" in Tashkent time. */
export function updatedLabel(isoTs: string, lang: Lang): string {
  const d = new Date(isoTs);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return `${shortDate(date, lang)}, ${time}`;
}

export type MenuAction = keyof Dict["menu"];

/** Maps a main-menu button label, in any language, to its action. */
export function menuAction(text: string): MenuAction | null {
  for (const lang of LANGS) {
    for (const [key, label] of Object.entries(T[lang].menu)) {
      if (label === text) return key as MenuAction;
    }
  }
  return null;
}
