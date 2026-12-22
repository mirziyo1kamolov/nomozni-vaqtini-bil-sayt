import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/server/cron-auth.server";

export const Route = createFileRoute("/api/public/jobs/notifications")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { runNotifications } = await import("@/server/notifications.server");
        const result = await runNotifications();
        return Response.json({ success: true, ...result });
      },
    },
  },
});
