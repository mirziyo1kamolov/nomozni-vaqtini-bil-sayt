import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi, afterEach } from "vitest";

const counters = vi.hoisted(() => ({ writes: 0, active: 0, peak: 0, fail: false }));
vi.mock("@/server/supabase.server", () => ({
  supabaseAdmin: {
    from: () => {
      const write = async () => {
        counters.writes++;
        counters.active++;
        counters.peak = Math.max(counters.peak, counters.active);
        await new Promise((resolve) => setTimeout(resolve, 30));
        counters.active--;
        return { error: null };
      };
      return { upsert: write, insert: write, update: () => ({ eq: write }) };
    },
  },
}));

import { fetchAndStore, type SourceLocation } from "@/server/weather.server";

const location: SourceLocation = {
  id: 51, name_uz: "Chiroqchi", is_available: true, weather_location_id: null,
  source_url: null, obhavo_url: "https://www.ob-havo.com/asia/uzbekistan/qashqadaryo/chiroqchi",
  obhavo_token: "test", obhavo_place: "chiroqchi", obhavo_city: "Chiroqchi",
};
const fixture = readFileSync(resolve(__dirname, "fixtures/obhavo-com-chiroqchi.json"), "utf8");

function setup() {
  Object.assign(counters, { writes: 0, active: 0, peak: 0, fail: false });
  const source = vi.fn(async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
    return new Response(counters.fail ? "{}" : fixture, { status: counters.fail ? 503 : 200 });
  });
  vi.stubGlobal("fetch", source);
  return source;
}

afterEach(() => vi.unstubAllGlobals());

describe("concurrent weather refreshes", () => {
  it("shares one source request and one persistence pass for four simultaneous callers", async () => {
    const source = setup();
    const started = performance.now();
    const results = await Promise.all(Array.from({ length: 4 }, () => fetchAndStore(location)));
    console.log(JSON.stringify({ scenario: "four same-place cache misses", elapsed_ms: Math.round(performance.now() - started), source_calls: source.mock.calls.length, writes: counters.writes, peak_writes: counters.peak }));
    expect(source).toHaveBeenCalledTimes(1);
    expect(counters.writes).toBe(4);
    expect(results.every((r) => r === results[0])).toBe(true);
    // Completion must release the entry, not become an extra cache.
    await fetchAndStore(location);
    expect(source).toHaveBeenCalledTimes(2);
  });

  it("releases a failed refresh so a later caller can recover", async () => {
    const source = setup();
    counters.fail = true;
    const failed = await Promise.allSettled([fetchAndStore(location), fetchAndStore(location)]);
    expect(failed.every((r) => r.status === "rejected")).toBe(true);
    counters.fail = false;
    const recovered = await fetchAndStore(location);
    expect(recovered.location_id).toBe(51);
    expect(source).toHaveBeenCalledTimes(2);
  });

  it("does not merge requests for different places", async () => {
    const source = setup();
    const result = await Promise.all([fetchAndStore(location), fetchAndStore({ ...location, id: 52 })]);
    expect(source).toHaveBeenCalledTimes(2);
    expect(result.map((r) => r.location_id)).toEqual([51, 52]);
  });
});