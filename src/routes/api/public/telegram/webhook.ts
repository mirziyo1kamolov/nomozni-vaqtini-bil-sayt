import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { verifyWebhookSecret } = await import("@/server/telegram-api.server");
        if (!(await verifyWebhookSecret(request.headers.get("X-Telegram-Bot-Api-Secret-Token")))) {
          return new Response("Unauthorized", { status: 401 });
        }

        let update: { update_id?: unknown };
        try {
          update = await request.json();
        } catch {
          return Response.json({ ok: true, ignored: "invalid json" });
        }
        if (typeof update.update_id !== "number") return Response.json({ ok: true, ignored: true });

        // Load the bot code while the duplicate check runs.
        const botModule = import("@/server/bot.server");
        const { supabaseAdmin } = await import("@/server/supabase.server");
        const kind = "callback_query" in update ? "callback_query" : "message" in update ? "message" : "other";
        // Duplicate protection: Telegram retries deliveries, so each update_id is processed once.
        const { error: dupError } = await supabaseAdmin
          .from("telegram_updates")
          .insert({ update_id: update.update_id, kind });
        if (dupError) {
          if (dupError.code === "23505") return Response.json({ ok: true, duplicate: true });
          console.error("telegram_updates insert failed", dupError);
        }

        try {
          const { handleUpdate } = await botModule;
          await handleUpdate(update as Parameters<typeof handleUpdate>[0]);
        } catch (e) {
          console.error("Telegram update failed", e);
        }
        // Always 200 so Telegram does not retry an update that already failed in our code.
        return Response.json({ ok: true });
      },
    },
  },
});
