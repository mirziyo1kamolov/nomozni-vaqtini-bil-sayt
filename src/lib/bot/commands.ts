// Bot command menu per language, registered with Telegram's setMyCommands after deployment.
import type { Lang } from "./i18n";

export const BOT_COMMANDS: Record<Lang, { command: string; description: string }[]> = {
  uz: [
    { command: "start", description: "Botni ishga tushirish" },
    { command: "prayer", description: "Namoz vaqtlari" },
    { command: "prayer_reminders", description: "Namoz eslatmalari" },
    { command: "weather", description: "Hozirgi ob-havo" },
    { command: "forecast", description: "Ob-havo prognozi" },
    { command: "location", description: "Hudud tanlash" },
    { command: "reminders", description: "Ob-havo eslatmalari" },
    { command: "support", description: "Adminga yozish" },
    { command: "language", description: "Tilni oʻzgartirish" },
    { command: "help", description: "Yordam" },
  ],
  ru: [
    { command: "start", description: "Запустить бота" },
    { command: "prayer", description: "Время намаза" },
    { command: "prayer_reminders", description: "Напоминания намаза" },
    { command: "weather", description: "Погода сейчас" },
    { command: "forecast", description: "Прогноз погоды" },
    { command: "location", description: "Выбрать район" },
    { command: "reminders", description: "Напоминания погоды" },
    { command: "support", description: "Написать админу" },
    { command: "language", description: "Сменить язык" },
    { command: "help", description: "Помощь" },
  ],
  en: [
    { command: "start", description: "Start the bot" },
    { command: "prayer", description: "Prayer times" },
    { command: "prayer_reminders", description: "Prayer reminders" },
    { command: "weather", description: "Current weather" },
    { command: "forecast", description: "Weather forecast" },
    { command: "location", description: "Choose location" },
    { command: "reminders", description: "Weather reminders" },
    { command: "support", description: "Message the admin" },
    { command: "language", description: "Change language" },
    { command: "help", description: "Help" },
  ],
};

export const BOT_DESCRIPTION: Record<Lang, { description: string; short: string }> = {
  uz: {
    description:
      "🕌 Namoz Vaqti Pro — namoz-vaqti.uz ma’lumotlari bilan bugungi, haftalik va oylik namoz jadvali, har namoz uchun alohida eslatmalar hamda aniq ob-havo va prognoz.",
    short: "Namoz vaqtlari, har namoz uchun eslatmalar va ob-havo 🕌",
  },
  ru: {
    description:
      "🕌 Namoz Vaqti Pro — расписание намаза на сегодня, неделю и месяц по namoz-vaqti.uz, отдельные напоминания для каждого намаза, точная погода и прогноз.",
    short: "Время намаза, напоминания и прогноз погоды 🕌",
  },
  en: {
    description:
      "🕌 Namoz Vaqti Pro — daily, weekly and monthly prayer schedules from namoz-vaqti.uz, individual reminders for every prayer, accurate weather and forecasts.",
    short: "Prayer times, individual reminders and weather 🕌",
  },
};
