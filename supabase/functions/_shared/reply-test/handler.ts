// HTTP handler for the one optional endpoint: POST /style. Dependencies are injected
// so it can be tested without Deno, a network or a model key.
//
// It makes at most one provider call per request and never retries. When it can't
// answer, it says so, and the page builds the profile from templates instead.
import type { ErrorCode, StyleRequest, StyleResponse } from "./contract.ts";
import { STYLE_LIMITS, styleRequestSchema } from "./contract.ts";
import type { ServerConfig } from "./config.ts";
import type { LiveCallLimiter } from "./limiter.ts";
import type { ModelAdapter } from "./model-adapter.ts";
import { ModelError } from "./model-adapter.ts";
import { STYLE_OUTPUT_SCHEMA, STYLE_PROMPT_VERSION, STYLE_SYSTEM_PROMPT, styleUserPrompt } from "./prompts.ts";
import { checkModelProfile } from "./style.ts";

/** Operational fields only: no samples, prompts, model text, session IDs or addresses. */
export interface OperationLog {
  op: "style" | "request";
  outcome: string;
  status: number;
  promptVersion?: string;
  provider?: string;
  model?: string;
  issues?: string[];
  inputTokens?: number;
  outputTokens?: number;
  durationBucket?: "<2s" | "2-6s" | "6-15s" | ">15s";
}
export interface HandlerDeps {
  config: ServerConfig;
  adapter: ModelAdapter | null;
  limiter: LiveCallLimiter | null;
  now: () => number;
  log: (entry: OperationLog) => void;
}

const STATUS: Record<ErrorCode, number> = { INVALID_INPUT: 400, RATE_LIMITED: 429, TEMPORARY_UNAVAILABLE: 503, INTERNAL_ERROR: 500 };

class RequestError extends Error {
  constructor(readonly code: ErrorCode, readonly outcome: string, readonly status = STATUS[code], readonly detail: Partial<OperationLog> = {}) {
    super(outcome);
  }
}

const durationBucket = (ms: number): OperationLog["durationBucket"] => (ms < 2_000 ? "<2s" : ms < 6_000 ? "2-6s" : ms < 15_000 ? "6-15s" : ">15s");

export async function keyedHash(value: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
  return Array.from(signature.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function readBody(req: Request): Promise<unknown> {
  if (!/^application\/json\b/i.test(req.headers.get("content-type") ?? "")) throw new RequestError("INVALID_INPUT", "content_type", 415);
  if (Number(req.headers.get("content-length") ?? 0) > STYLE_LIMITS.bodyBytes) throw new RequestError("INVALID_INPUT", "body_too_large", 413);
  const reader = req.body?.getReader();
  if (!reader) throw new RequestError("INVALID_INPUT", "empty_body");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > STYLE_LIMITS.bodyBytes) {
      await reader.cancel();
      throw new RequestError("INVALID_INPUT", "body_too_large", 413);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new RequestError("INVALID_INPUT", "invalid_json_body");
  }
}

export function createHandler(deps: HandlerDeps): (req: Request) => Promise<Response> {
  const { config } = deps;

  async function handleStyle(req: Request, input: StyleRequest): Promise<[StyleResponse, OperationLog]> {
    const { live, hashSecret } = config;
    if (!live || !hashSecret || !deps.adapter || !deps.limiter) throw new RequestError("TEMPORARY_UNAVAILABLE", "live_disabled");
    // The learner agreed to one named provider. Anything else must not see the text.
    if (input.provider !== live.provider) throw new RequestError("TEMPORARY_UNAVAILABLE", "provider_mismatch");

    const address = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    // The day is part of the value, so a hash can't be linked across days.
    const clientHash = await keyedHash(`${new Date(deps.now()).toISOString().slice(0, 10)}:${address}`, hashSecret);
    const reserved = await deps.limiter.reserve({ sessionId: input.sessionId, clientHash });
    if (reserved.allowed === false) {
      throw new RequestError(reserved.reason === "unavailable" ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED", `limited_${reserved.reason}`);
    }

    const about = { promptVersion: STYLE_PROMPT_VERSION, provider: live.provider, model: live.model };
    let output;
    try {
      output = await deps.adapter.complete({
        system: STYLE_SYSTEM_PROMPT,
        user: styleUserPrompt(input),
        schema: STYLE_OUTPUT_SCHEMA,
        maxTokens: live.maxOutputTokens,
        signal: AbortSignal.timeout(live.timeoutMs),
      });
    } catch (error) {
      const kind = error instanceof ModelError ? error.kind : "upstream";
      const usage = error instanceof ModelError ? error.usage : {};
      throw new RequestError(kind === "rate_limited" ? "RATE_LIMITED" : "TEMPORARY_UNAVAILABLE", `model_${kind}`, undefined, { ...about, ...usage });
    }
    const usage = { inputTokens: output.inputTokens, outputTokens: output.outputTokens };
    const checked = checkModelProfile(output.json, input);
    if (checked.ok === false) throw new RequestError("TEMPORARY_UNAVAILABLE", "invalid_output", undefined, { ...about, ...usage, issues: checked.issues });
    return [{ provider: live.provider, ...checked.value }, { op: "style", outcome: "ok", status: 200, ...about, ...usage }];
  }

  return async (req) => {
    const started = deps.now();
    const origin = req.headers.get("origin") ?? "";
    const originAllowed = config.allowedOrigins.includes(origin);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      Vary: "Origin",
      ...(originAllowed
        ? {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers":
              "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
          }
        : {}),
    };
    if (req.method === "OPTIONS") return new Response(null, { status: originAllowed ? 204 : 403, headers });
    try {
      if (!originAllowed) throw new RequestError("INVALID_INPUT", "origin", 403);
      if (req.method !== "POST") throw new RequestError("INVALID_INPUT", "method", 405);
      if (!/\/style\/?$/.test(new URL(req.url).pathname)) throw new RequestError("INVALID_INPUT", "route", 404);
      const parsed = styleRequestSchema.safeParse(await readBody(req));
      if (!parsed.success) throw new RequestError("INVALID_INPUT", "schema");
      const [response, log] = await handleStyle(req, parsed.data as StyleRequest);
      deps.log({ ...log, durationBucket: durationBucket(deps.now() - started) });
      return new Response(JSON.stringify(response), { status: 200, headers });
    } catch (error) {
      const e = error instanceof RequestError ? error : new RequestError("INTERNAL_ERROR", "unhandled");
      deps.log({ op: "request", outcome: e.outcome, status: e.status, ...e.detail, durationBucket: durationBucket(deps.now() - started) });
      return new Response(JSON.stringify({ code: e.code }), { status: e.status, headers });
    }
  };
}
