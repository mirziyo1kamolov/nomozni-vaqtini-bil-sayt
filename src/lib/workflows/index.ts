import { defineSchedule, every, registerWorkflows } from "@lovable.dev/workflows-sdk";
import { prayerReminders } from "./prayer-reminders";

const prayerReminderSchedule = defineSchedule({
  id: "prayer-reminders-every-five-minutes",
  workflow: prayerReminders,
  cadence: every({ minutes: 5 }),
  timeZone: "Asia/Tashkent",
  input: {},
  overlapPolicy: "skip",
  enabled: true,
});

export default registerWorkflows({ workflows: [prayerReminders], triggers: [prayerReminderSchedule] });
