import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/server/cron-auth.server";

export const Route = createFileRoute("/api/public/jobs/warm-weather")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { warmWeather } = await import("@/server/weather.server");
        const result = await warmWeather();
        return Response.json({ success: true, ...result });
      },
    },
  },
});
