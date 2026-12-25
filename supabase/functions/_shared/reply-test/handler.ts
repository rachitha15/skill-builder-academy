// HTTP handler for the two Reply Test endpoints. All dependencies are injected so
// it can be tested without Deno, a network or a model key.
import type { ErrorCode, Mode, ReplyContent, ReplyRequest, ReplyResponse, RoundContent, RoundRequest, RoundResponse, SafeError } from "./contract.ts";
import { LIMITS, SCHEMA_VERSION, UNSURE_LABEL, replyRequestSchema, roundRequestSchema } from "./contract.ts";
import type { ServerConfig } from "./config.ts";
import { buildCuratedRound, buildScenario, composeFallbackReply } from "./curated.ts";
import type { EnvelopePayload } from "./envelope.ts";
import { ENVELOPE_TTL_SECONDS, keyedHash, signEnvelope, verifyEnvelope } from "./envelope.ts";
import { getFixture, getFixtureById } from "./fixtures/index.ts";
import type { ScenarioFixture } from "./fixtures/types.ts";
import type { LiveCallLimiter } from "./limiter.ts";
import type { ModelAdapter } from "./model-adapter.ts";
import { ModelError } from "./model-adapter.ts";
import {
  REPLY_OUTPUT_SCHEMA, REPLY_PROMPT_VERSION, REPLY_SYSTEM_PROMPT, ROUND_OUTPUT_SCHEMA, ROUND_PROMPT_VERSION, ROUND_SYSTEM_PROMPT,
  replyUserPrompt, roundUserPrompt,
} from "./prompts.ts";
import type { Validated } from "./validation.ts";
import { validateReply, validateRound } from "./validation.ts";

/** Operational fields only: no prompts, model text, tokens, exercise IDs or addresses. */
export interface OperationLog {
  op: "round" | "reply" | "request";
  outcome: string;
  mode?: Mode;
  status: number;
  templateId?: string;
  promptVersion?: string;
  model?: string;
  attempts?: number;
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
  newId: () => string;
  log: (entry: OperationLog) => void;
}

const MESSAGES: Record<ErrorCode, [number, string]> = {
  INVALID_INPUT: [400, "Something in that request didn't look right. Please start the example again."],
  EXPIRED_ROUND: [410, "This example has expired. Your choices are saved, and you can carry on with the curated version."],
  RATE_LIMITED: [429, "Live examples are busy right now. You can carry on with the curated version."],
  TEMPORARY_UNAVAILABLE: [503, "Live examples aren't available right now. You can carry on with the curated version."],
  INTERNAL_ERROR: [500, "Something went wrong on our side. You can carry on with the curated version."],
};

class RequestError extends Error {
  constructor(readonly code: ErrorCode, readonly outcome: string, readonly statusOverride?: number) {
    super(outcome);
  }
}

const durationBucket = (ms: number) => (ms < 2_000 ? "<2s" : ms < 6_000 ? "2-6s" : ms < 15_000 ? "6-15s" : ">15s") as OperationLog["durationBucket"];

async function readBody(req: Request): Promise<unknown> {
  if (!/^application\/json\b/i.test(req.headers.get("content-type") ?? "")) throw new RequestError("INVALID_INPUT", "content_type", 415);
  if (Number(req.headers.get("content-length") ?? 0) > LIMITS.bodyBytes) throw new RequestError("INVALID_INPUT", "body_too_large", 413);
  const reader = req.body?.getReader();
  if (!reader) throw new RequestError("INVALID_INPUT", "empty_body");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > LIMITS.bodyBytes) {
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

function checkFieldSize(body: unknown): void {
  if (!body || typeof body !== "object") throw new RequestError("INVALID_INPUT", "not_an_object");
  const rest: Record<string, unknown> = { ...(body as Record<string, unknown>) };
  delete rest.roundToken;
  delete rest.previousRoundToken;
  if (new TextEncoder().encode(JSON.stringify(rest)).byteLength > LIMITS.nonEnvelopeBytes) {
    throw new RequestError("INVALID_INPUT", "fields_too_large", 413);
  }
}

interface LiveOutcome<T> {
  value: T | null;
  outcome: string;
  attempts: number;
  issues: string[];
  inputTokens: number;
  outputTokens: number;
}

/** At most two provider attempts (one try, one repair), each reserved with the limiter first. */
async function runLive<T>(
  deps: HandlerDeps,
  reservation: { exerciseId: string; clientHash: string },
  call: { system: string; user: (issues: string[]) => string; schema: Record<string, unknown>; maxTokens: number },
  check: (json: unknown) => Validated<T>,
): Promise<LiveOutcome<T>> {
  const result: LiveOutcome<T> = { value: null, outcome: "live_disabled", attempts: 0, issues: [], inputTokens: 0, outputTokens: 0 };
  const { live } = deps.config;
  if (!live || !deps.adapter || !deps.limiter) return result;
  // One deadline covers both attempts, so a repair can't double the wait.
  const signal = AbortSignal.timeout(live.timeoutMs);
  for (let attempt = 0; attempt < 2; attempt++) {
    const reserved = await deps.limiter.reserve(reservation);
    if (reserved.allowed === false) {
      result.outcome = `limited_${reserved.reason}`;
      return result;
    }
    if (signal.aborted) {
      result.outcome = "model_timeout";
      return result;
    }
    result.attempts++;
    try {
      const output = await deps.adapter.complete({
        system: call.system, user: call.user(result.issues), schema: call.schema, maxTokens: call.maxTokens, signal,
      });
      result.inputTokens += output.inputTokens;
      result.outputTokens += output.outputTokens;
      const checked = check(output.json);
      if (checked.ok === true) {
        result.value = checked.value;
        result.outcome = attempt === 0 ? "live" : "live_repaired";
        return result;
      }
      result.issues = checked.issues;
      result.outcome = "invalid_output";
    } catch (error) {
      const kind = error instanceof ModelError ? error.kind : "upstream";
      result.outcome = `model_${kind}`;
      if (error instanceof ModelError) {
        result.inputTokens += error.usage.inputTokens;
        result.outputTokens += error.usage.outputTokens;
      }
      // Only malformed output is worth a second paid attempt.
      if (kind !== "invalid_json") return result;
      result.issues = ["invalid_json"];
    }
  }
  return result;
}

/** Merges model prose into the server-owned scenario. Facts and strategies never come from the model. */
export function mergeRound(json: unknown, fixture: ScenarioFixture, scenarioId: string): Validated<RoundContent> {
  const m = json as {
    incoming?: unknown; baseline?: unknown; audit?: unknown; aiInsight?: unknown; decisionQuestion?: unknown;
    options?: Partial<Record<"a" | "b" | "unsure", { label?: unknown; tradeoff?: unknown }>>;
  } | null;
  if (!m || typeof m !== "object" || !m.options || !Array.isArray(m.audit)) return { ok: false, issues: ["shape"] };
  const { options } = m;
  const option = (id: "a" | "b") => ({
    id, label: options[id]?.label, tradeoff: options[id]?.tradeoff,
    strategy: fixture.options[id].strategy, allowedFactIds: [...fixture.options[id].allowedFactIds],
  });
  return validateRound(
    {
      scenario: { ...buildScenario(fixture, scenarioId), incoming: m.incoming },
      baseline: m.baseline,
      audit: m.audit.map((item: Record<string, unknown>, i: number) => ({
        id: `a${i + 1}`, tag: item?.tag, quote: item?.quote, explanation: item?.explanation, factIds: item?.factIds,
      })),
      aiInsight: m.aiInsight,
      decisionQuestion: m.decisionQuestion,
      options: [option("a"), option("b"), {
        id: "unsure", label: UNSURE_LABEL, tradeoff: options.unsure?.tradeoff,
        strategy: fixture.options.unsure.strategy, allowedFactIds: [...fixture.options.unsure.allowedFactIds],
      }],
    },
    fixture,
  );
}

export function createHandler(deps: HandlerDeps): (req: Request) => Promise<Response> {
  const { config } = deps;

  const requireSecret = (): string => {
    if (!config.signingSecret) throw new RequestError("TEMPORARY_UNAVAILABLE", "signing_not_configured");
    return config.signingSecret;
  };
  const openEnvelope = async (token: string, exerciseId: string): Promise<EnvelopePayload> => {
    const result = await verifyEnvelope(token, requireSecret(), exerciseId, Math.floor(deps.now() / 1000));
    if (result.ok === true) return result.payload;
    throw new RequestError(result.reason === "expired" ? "EXPIRED_ROUND" : "INVALID_INPUT", `envelope_${result.reason}`);
  };
  const clientHash = async (req: Request): Promise<string> => {
    const address = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    // The day is part of the key, so a hash can't be linked across days.
    return keyedHash(`${new Date(deps.now()).toISOString().slice(0, 10)}:${address}`, requireSecret());
  };

  async function handleRound(req: Request, input: RoundRequest): Promise<[RoundResponse, OperationLog]> {
    const secret = requireSecret();
    if (input.roundNumber === 2) {
      const previous = await openEnvelope(input.previousRoundToken as string, input.exerciseId);
      if (previous.roundNumber !== 1 || previous.roleId !== input.roleId) throw new RequestError("INVALID_INPUT", "transfer_mismatch");
    }
    const fixture = getFixture(input.roleId, input.roundNumber);
    const live = await runLive(
      deps,
      { exerciseId: input.exerciseId, clientHash: config.live ? await clientHash(req) : "" },
      {
        system: ROUND_SYSTEM_PROMPT,
        user: (issues) => roundUserPrompt(fixture, issues),
        schema: ROUND_OUTPUT_SCHEMA,
        maxTokens: config.live?.maxRoundTokens ?? 0,
      },
      (json) => mergeRound(json, fixture, `${fixture.templateId}-${deps.newId().slice(0, 8).toLowerCase()}`),
    );
    const round = live.value ?? buildCuratedRound(fixture);
    const mode: Mode = live.value ? "live" : "curated";
    const iat = Math.floor(deps.now() / 1000);
    const exp = iat + ENVELOPE_TTL_SECONDS;
    const roundToken = await signEnvelope(
      {
        v: 1, exerciseId: input.exerciseId, roleId: input.roleId, scenarioType: fixture.scenarioType, roundNumber: input.roundNumber,
        templateId: fixture.templateId, templateVersion: fixture.templateVersion, mode, ...(live.value ? { round } : {}), iat, exp,
      },
      secret,
    );
    return [
      { schemaVersion: SCHEMA_VERSION, mode, round, roundToken, expiresAt: new Date(exp * 1000).toISOString() },
      logEntry("round", mode, fixture.templateId, ROUND_PROMPT_VERSION, live),
    ];
  }

  async function handleReply(req: Request, input: ReplyRequest): Promise<[ReplyResponse, OperationLog]> {
    const envelope = await openEnvelope(input.roundToken, input.exerciseId);
    const fixture = getFixtureById(envelope.templateId);
    if (!fixture || fixture.templateVersion !== envelope.templateVersion) throw new RequestError("EXPIRED_ROUND", "template_retired");
    const round = envelope.mode === "live" && envelope.round ? envelope.round : buildCuratedRound(fixture);
    const choices = { decisionId: input.decisionId, toneId: input.toneId, preferProse: input.preferProse };
    const live = await runLive<ReplyContent>(
      deps,
      { exerciseId: input.exerciseId, clientHash: config.live ? await clientHash(req) : "" },
      {
        system: REPLY_SYSTEM_PROMPT,
        user: (issues) => replyUserPrompt(round, fixture, choices, issues),
        schema: REPLY_OUTPUT_SCHEMA,
        maxTokens: config.live?.maxReplyTokens ?? 0,
      },
      (json) => validateReply(json, round, fixture, input.decisionId),
    );
    const mode: Mode = live.value ? "live" : "curated";
    return [
      { schemaVersion: SCHEMA_VERSION, mode, reply: live.value ?? composeFallbackReply(round, choices) },
      logEntry("reply", mode, fixture.templateId, REPLY_PROMPT_VERSION, live),
    ];
  }

  function logEntry(op: "round" | "reply", mode: Mode, templateId: string, promptVersion: string, live: LiveOutcome<unknown>): OperationLog {
    return {
      op, mode, templateId, promptVersion, status: 200, outcome: live.outcome, attempts: live.attempts, issues: live.issues,
      model: config.live?.model, inputTokens: live.inputTokens, outputTokens: live.outputTokens,
    };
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
            "Access-Control-Expose-Headers": "Retry-After",
          }
        : {}),
    };
    const fail = (error: RequestError): Response => {
      const [status, message] = MESSAGES[error.code];
      const body: SafeError = { code: error.code, message };
      const finalStatus = error.statusOverride ?? status;
      deps.log({ op: "request", outcome: error.outcome, status: finalStatus, durationBucket: durationBucket(deps.now() - started) });
      return new Response(JSON.stringify(body), { status: finalStatus, headers });
    };

    if (req.method === "OPTIONS") return new Response(null, { status: originAllowed ? 204 : 403, headers });
    try {
      if (!originAllowed) throw new RequestError("INVALID_INPUT", "origin", 403);
      if (req.method !== "POST") throw new RequestError("INVALID_INPUT", "method", 405);
      const route = /\/(round|reply)\/?$/.exec(new URL(req.url).pathname)?.[1];
      if (!route) throw new RequestError("INVALID_INPUT", "route", 404);
      const body = await readBody(req);
      checkFieldSize(body);
      const parsed = (route === "round" ? roundRequestSchema : replyRequestSchema).safeParse(body);
      if (!parsed.success) throw new RequestError("INVALID_INPUT", "schema");
      const [response, log] =
        route === "round"
          ? await handleRound(req, parsed.data as RoundRequest)
          : await handleReply(req, parsed.data as ReplyRequest);
      deps.log({ ...log, durationBucket: durationBucket(deps.now() - started) });
      return new Response(JSON.stringify(response), { status: 200, headers });
    } catch (error) {
      return fail(error instanceof RequestError ? error : new RequestError("INTERNAL_ERROR", "unhandled"));
    }
  };
}
