import { createWorkflow } from "@lovable.dev/workflows-sdk";
import { z } from "zod";
import { runPrayerNotifications } from "@/server/prayer-notifications.server";

export const prayerReminders = createWorkflow({
  id: "prayer-reminders",
  version: "v1",
  description: "Sends each enabled prayer reminder once per day at the selected Tashkent time.",
  input: z.object({}),
  output: z.object({ checked: z.number(), sent: z.number(), skipped: z.number(), failed: z.number() }),
}).handler(async (ctx) => {
  const now = await ctx.now({
    id: "current-time",
    meta: {
      title: "Check current time",
      description: "Records one consistent time for this reminder run so retries use the same schedule.",
    },
  });
  return ctx.step("send-due-reminders", () => runPrayerNotifications(new Date(now)), {
    timeout: 600000,
    retry: { maxAttempts: 2, backoff: "exponential", baseMs: 1000 },
    meta: {
      title: "Send due prayer reminders",
      description: `Sends prayer reminders in each user's chosen language and location.
- Sends only reminders due within the current five-minute window.
- Uses each person's selected advance notice, from prayer time to 30 minutes before.
- Skips blocked or banned users.
- Delivers each reminder at most once per day, including after a retry.`,
    },
  });
});
