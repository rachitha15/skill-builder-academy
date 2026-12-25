// Server configuration. Anything missing or invalid means curated mode: live
// generation has to be switched on completely and deliberately.
export interface LiveConfig {
  provider: "anthropic";
  model: string;
  apiKey: string;
  effort: "low" | "medium" | "high" | null;
  dailyLimit: number;
  sessionLimit: number;
  ipHourlyLimit: number;
  timeoutMs: number;
  maxRoundTokens: number;
  maxReplyTokens: number;
  supabaseUrl: string;
  serviceRoleKey: string;
}
export interface ServerConfig {
  signingSecret: string | null;
  live: LiveConfig | null;
  /** Why live mode is off: setting names only, never values. */
  liveBlockedBy: string[];
  allowedOrigins: string[];
}

const DEFAULT_ORIGINS = ["https://untutorial.in", "https://www.untutorial.in", "http://localhost:8080"];
const MIN_SECRET_LENGTH = 32;

function integer(value: string | undefined, fallback: number, min: number, max: number): number | null {
  if (value === undefined || value.trim() === "") return fallback;
  if (!/^\d+$/.test(value.trim())) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

export function readConfig(env: (name: string) => string | undefined): ServerConfig {
  const get = (name: string) => env(name)?.trim() || undefined;
  const secret = get("REPLY_TEST_SIGNING_SECRET");
  const signingSecret = secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;

  const blocked: string[] = [];
  const need = <T>(name: string, value: T | null | undefined): T => {
    if (value === null || value === undefined) blocked.push(name);
    return value as T;
  };
  const effortRaw = get("REPLY_TEST_EFFORT") ?? "low";
  const provider = get("REPLY_TEST_PROVIDER");
  if (get("REPLY_TEST_MODE") !== "live") blocked.push("REPLY_TEST_MODE");
  need("REPLY_TEST_SIGNING_SECRET", signingSecret);
  const daily = integer(get("REPLY_TEST_DAILY_LIVE_CALLS"), 0, 0, 100_000);
  const live: LiveConfig = {
    provider: need("REPLY_TEST_PROVIDER", provider === "anthropic" ? provider : null),
    model: need("REPLY_TEST_MODEL", get("REPLY_TEST_MODEL")),
    // A dedicated key on purpose: the course functions' ANTHROPIC_API_KEY is not reused.
    apiKey: need("REPLY_TEST_API_KEY", get("REPLY_TEST_API_KEY")),
    effort: need(
      "REPLY_TEST_EFFORT",
      (["low", "medium", "high", "none"] as const).find((e) => e === effortRaw),
    ) as LiveConfig["effort"],
    dailyLimit: need("REPLY_TEST_DAILY_LIVE_CALLS", daily ? daily : null),
    sessionLimit: need("REPLY_TEST_SESSION_MAX_LIVE_CALLS", integer(get("REPLY_TEST_SESSION_MAX_LIVE_CALLS"), 6, 1, 6)),
    ipHourlyLimit: need("REPLY_TEST_IP_HOURLY_LIVE_CALLS", integer(get("REPLY_TEST_IP_HOURLY_LIVE_CALLS"), 20, 1, 1_000)),
    timeoutMs: need("REPLY_TEST_MODEL_TIMEOUT_MS", integer(get("REPLY_TEST_MODEL_TIMEOUT_MS"), 12_000, 1_000, 30_000)),
    maxRoundTokens: need("REPLY_TEST_MAX_ROUND_OUTPUT_TOKENS", integer(get("REPLY_TEST_MAX_ROUND_OUTPUT_TOKENS"), 1_600, 200, 8_000)),
    maxReplyTokens: need("REPLY_TEST_MAX_REPLY_OUTPUT_TOKENS", integer(get("REPLY_TEST_MAX_REPLY_OUTPUT_TOKENS"), 900, 200, 8_000)),
    // Injected by Supabase. Used only for the shared limiter.
    supabaseUrl: need("SUPABASE_URL", get("SUPABASE_URL")),
    serviceRoleKey: need("SUPABASE_SERVICE_ROLE_KEY", get("SUPABASE_SERVICE_ROLE_KEY")),
  };
  if ((live.effort as string) === "none") live.effort = null;

  const extraOrigins = (get("REPLY_TEST_ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter((o) => /^https?:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(o));

  return {
    signingSecret,
    live: blocked.length ? null : live,
    liveBlockedBy: blocked,
    allowedOrigins: [...DEFAULT_ORIGINS, ...extraOrigins],
  };
}
