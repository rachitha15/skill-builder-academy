// Server configuration for the optional live comparison. Anything missing or invalid
// means "off": the page then keeps its written examples.
import type { Provider } from "./contract.ts";
import { PROVIDERS } from "./contract.ts";

export interface LiveConfig {
  provider: Provider;
  model: string;
  apiKey: string;
  effort: "low" | "medium" | "high" | null;
  dailyLimit: number;
  sessionLimit: number;
  ipHourlyLimit: number;
  timeoutMs: number;
  maxOutputTokens: number;
  supabaseUrl: string;
  serviceRoleKey: string;
}
export interface ServerConfig {
  /** Keys the hash of a caller's address. Null when live is off. */
  hashSecret: string | null;
  live: LiveConfig | null;
  /** Why live mode is off: setting names only, never values. */
  liveBlockedBy: string[];
  allowedOrigins: string[];
}

const DEFAULT_ORIGINS = ["https://untutorial.in", "https://www.untutorial.in", "http://localhost:8080"];
const MIN_SECRET_LENGTH = 32;
/** Groq's id for GPT-OSS 20B. Other providers have no default. */
const DEFAULT_MODELS: Partial<Record<Provider, string>> = { groq: "openai/gpt-oss-20b" };

function integer(value: string | undefined, fallback: number, min: number, max: number): number | null {
  if (value === undefined || value.trim() === "") return fallback;
  if (!/^\d+$/.test(value.trim())) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

export function readConfig(env: (name: string) => string | undefined): ServerConfig {
  const get = (name: string) => env(name)?.trim() || undefined;
  const secret = get("REPLY_TEST_HASH_SECRET");
  const hashSecret = secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;

  const blocked: string[] = [];
  const need = <T>(name: string, value: T | null | undefined): T => {
    if (value === null || value === undefined) blocked.push(name);
    return value as T;
  };
  const effortRaw = get("REPLY_TEST_EFFORT") ?? "low";
  const provider = PROVIDERS.find((p) => p === get("REPLY_TEST_PROVIDER")) ?? null;
  if (get("REPLY_TEST_MODE") !== "live") blocked.push("REPLY_TEST_MODE");
  need("REPLY_TEST_HASH_SECRET", hashSecret);
  const daily = integer(get("REPLY_TEST_DAILY_LIVE_CALLS"), 0, 0, 100_000);
  const live: LiveConfig = {
    provider: need("REPLY_TEST_PROVIDER", provider),
    model: need("REPLY_TEST_MODEL", get("REPLY_TEST_MODEL") ?? (provider ? DEFAULT_MODELS[provider] : undefined)),
    // A dedicated personal key on purpose: the course functions' key is never reused.
    apiKey: need("REPLY_TEST_API_KEY", get("REPLY_TEST_API_KEY")),
    effort: need(
      "REPLY_TEST_EFFORT",
      (["low", "medium", "high", "none"] as const).find((e) => e === effortRaw),
    ) as LiveConfig["effort"],
    dailyLimit: need("REPLY_TEST_DAILY_LIVE_CALLS", daily ? daily : null),
    sessionLimit: need("REPLY_TEST_SESSION_MAX_LIVE_CALLS", integer(get("REPLY_TEST_SESSION_MAX_LIVE_CALLS"), 4, 2, 10)),
    ipHourlyLimit: need("REPLY_TEST_IP_HOURLY_LIVE_CALLS", integer(get("REPLY_TEST_IP_HOURLY_LIVE_CALLS"), 20, 2, 1_000)),
    // The browser gives up after 20 seconds, and the two limit checks can take 6 of them.
    timeoutMs: need("REPLY_TEST_MODEL_TIMEOUT_MS", integer(get("REPLY_TEST_MODEL_TIMEOUT_MS"), 12_000, 1_000, 13_000)),
    maxOutputTokens: need("REPLY_TEST_MAX_OUTPUT_TOKENS", integer(get("REPLY_TEST_MAX_OUTPUT_TOKENS"), 800, 200, 4_000)),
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
    hashSecret,
    live: blocked.length ? null : live,
    liveBlockedBy: blocked,
    allowedOrigins: [...DEFAULT_ORIGINS, ...extraOrigins],
  };
}
