// Shared-secret check for the existing weather scheduler. New prayer reminders use App Workflows.
export async function authenticateCronRequest(request: Request): Promise<Response | null> {
  const currentSecret = process.env["LOVABLE_CRON_SECRET"];
  const previousSecret = process.env["LOVABLE_CRON_SECRET_PREVIOUS"];
  if (!currentSecret) return new Response("Server configuration error", { status: 500 });

  const token = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return new Response("Unauthorized", { status: 401 });

  const { createHash, timingSafeEqual } = await import("node:crypto");
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  const provided = digest(token);
  const currentMatches = timingSafeEqual(provided, digest(currentSecret));
  const previousMatches = timingSafeEqual(provided, digest(previousSecret ?? currentSecret));
  return currentMatches || previousMatches ? null : new Response("Unauthorized", { status: 401 });
}
