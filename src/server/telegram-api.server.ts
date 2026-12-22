// Telegram Bot API calls through the Lovable connector gateway (the gateway holds the bot token).
const GATEWAY_URL = "https://connector-gateway.lovable.dev/telegram";

function keys() {
  const LOVABLE_API_KEY = process.env["LOVABLE_API_KEY"];
  const TELEGRAM_API_KEY = process.env["TELEGRAM_API_KEY"];
  if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");
  if (!TELEGRAM_API_KEY) throw new Error("TELEGRAM_API_KEY is not configured");
  return { LOVABLE_API_KEY, TELEGRAM_API_KEY };
}

export class TelegramError extends Error {
  constructor(
    public method: string,
    public status: number,
    public description: string,
    public retryAfter: number | null,
  ) {
    super(`Telegram ${method} failed [${status}]: ${description}`);
  }
}

async function parse<T>(method: string, res: Response): Promise<T> {
  const raw = await res.text();
  let data: { ok?: boolean; result?: T; description?: string; parameters?: { retry_after?: number } } | null = null;
  try {
    data = JSON.parse(raw);
  } catch {
    /* non-JSON body */
  }
  if (!res.ok || !data?.ok) {
    console.error(`Telegram ${method} failed [${res.status}]: ${raw.slice(0, 500)}`);
    throw new TelegramError(method, res.status, data?.description ?? raw.slice(0, 200), data?.parameters?.retry_after ?? null);
  }
  return data.result as T;
}

export async function tg<T = unknown>(method: string, body: Record<string, unknown> = {}): Promise<T> {
  const { LOVABLE_API_KEY, TELEGRAM_API_KEY } = keys();
  const res = await fetch(`${GATEWAY_URL}/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "X-Connection-Api-Key": TELEGRAM_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  return parse<T>(method, res);
}

/** Multipart upload (e.g. sendDocument with a generated file). */
export async function tgUpload<T = unknown>(method: string, form: FormData): Promise<T> {
  const { LOVABLE_API_KEY, TELEGRAM_API_KEY } = keys();
  const res = await fetch(`${GATEWAY_URL}/${method}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "X-Connection-Api-Key": TELEGRAM_API_KEY },
    body: form,
  });
  return parse<T>(method, res);
}

/** Secret Telegram sends back in X-Telegram-Bot-Api-Secret-Token; derived so no extra secret is needed. */
export async function webhookSecret(): Promise<string> {
  const { TELEGRAM_API_KEY } = keys();
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(`telegram-webhook:${TELEGRAM_API_KEY}`).digest("base64url");
}

export async function verifyWebhookSecret(provided: string | null): Promise<boolean> {
  if (!provided) return false;
  const expected = await webhookSecret();
  const { timingSafeEqual } = await import("node:crypto");
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
