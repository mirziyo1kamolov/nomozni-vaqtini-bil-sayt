import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { normalizePrayerOptions } from "./prayer/web-options";
import { parsePrayerApi, type PrayerData } from "./prayer/types";

// Public source data only: the website does not require Telegram or stored accounts.
export const getWebPrayer = createServerFn({ method: "GET" })
  .inputValidator(z.object({ region: z.string(), period: z.string() }))
  .handler(async ({ data }): Promise<{ prayer: PrayerData | null; error: string | null }> => {
    const options = normalizePrayerOptions(data.region, data.period);
    const { prayerApiUrl } = await import("@/server/prayer.server");
    try {
      const response = await fetch(prayerApiUrl(options.region, options.period), {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`Prayer source HTTP ${response.status}`);
      return { prayer: parsePrayerApi(await response.json(), new Date().toISOString()), error: null };
    } catch (error) {
      console.error("Website prayer source unavailable", error instanceof Error ? error.message : error);
      return { prayer: null, error: "Rasmiy manbadan jadvalni olib bo‘lmadi. Qayta urinib ko‘ring yoki manbani oching." };
    }
  });