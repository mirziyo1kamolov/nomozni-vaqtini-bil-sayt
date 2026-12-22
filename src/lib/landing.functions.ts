import { createServerFn } from "@tanstack/react-start";

async function publicCount(table: "profiles" | "locations"): Promise<number | null> {
  try {
    const { supabaseAdmin } = await import("@/server/supabase.server");
    let query = supabaseAdmin.from(table).select("id", { count: "exact", head: true });
    if (table === "locations") query = query.eq("is_available", true);
    const { count, error } = await query;
    return error ? null : count;
  } catch {
    return null;
  }
}

// Public, read-only bot details and a live Tashkent schedule. No personal data is returned.
export const getLanding = createServerFn({ method: "GET" }).handler(async () => {
  const { tg } = await import("@/server/telegram-api.server");
  const { getPrayerTimes } = await import("@/server/prayer.server");
  const [me, users, places, prayer] = await Promise.all([
    tg<{ username: string; first_name: string }>("getMe").catch(() => null),
    publicCount("profiles"),
    publicCount("locations"),
    getPrayerTimes("toshkent-shahri", "today").catch(() => null),
  ]);
  return {
    // The verified connected bot remains a safe fallback if Telegram is briefly unavailable.
    username: me?.username ?? "NamozYoldoshUzAiBot",
    botName: me?.first_name ?? "Namoz Vaqti Pro",
    users,
    places,
    prayer,
  };
});
