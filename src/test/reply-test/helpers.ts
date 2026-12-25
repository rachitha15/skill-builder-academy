import { readConfig } from "../../../supabase/functions/_shared/reply-test/config";
import type { DecisionId, RoleId, RoundNumber, ToneId } from "../../../supabase/functions/_shared/reply-test/contract";
import { buildCuratedReply, buildCuratedRound } from "../../../supabase/functions/_shared/reply-test/curated";
import { getFixture } from "../../../supabase/functions/_shared/reply-test/fixtures/index";
import type { HandlerDeps, OperationLog } from "../../../supabase/functions/_shared/reply-test/handler";
import { createHandler } from "../../../supabase/functions/_shared/reply-test/handler";
import type { LimitDecision } from "../../../supabase/functions/_shared/reply-test/limiter";
import type { ModelRequest } from "../../../supabase/functions/_shared/reply-test/model-adapter";

// jsdom has no AbortSignal.timeout. Deno, where this code runs, does.
AbortSignal.timeout ??= (ms: number) => {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
};

export const SECRET = "test-signing-secret-that-is-long-enough";
export const EXERCISE = "3f2b8c1e-5a4d-4c6b-9e7f-0123456789ab";
export const OTHER_EXERCISE = "9f2b8c1e-5a4d-4c6b-9e7f-0123456789ab";
export const ORIGIN = "https://untutorial.in";
export const NOW = Date.UTC(2027, 0, 5, 9, 0, 0);

export const LIVE_ENV: Record<string, string> = {
  REPLY_TEST_MODE: "live",
  REPLY_TEST_PROVIDER: "anthropic",
  REPLY_TEST_MODEL: "test-model",
  REPLY_TEST_API_KEY: "test-provider-key",
  REPLY_TEST_SIGNING_SECRET: SECRET,
  REPLY_TEST_DAILY_LIVE_CALLS: "50",
  SUPABASE_URL: "https://project.example",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
};
export const configFrom = (env: Record<string, string>) => readConfig((name) => env[name]);

/** What a well-behaved model would return for a round: the fixture's own prose, in the model's output shape. */
export function modelRound(role: RoleId = "general", n: RoundNumber = 1) {
  const r = buildCuratedRound(getFixture(role, n));
  return {
    incoming: r.scenario.incoming,
    baseline: r.baseline,
    audit: r.audit.map(({ id: _id, ...rest }) => rest),
    aiInsight: r.aiInsight,
    decisionQuestion: r.decisionQuestion,
    options: {
      a: { label: r.options[0].label, tradeoff: r.options[0].tradeoff },
      b: { label: r.options[1].label, tradeoff: r.options[1].tradeoff },
      unsure: { tradeoff: r.options[2].tradeoff },
    },
  };
}
export const modelReply = (role: RoleId = "general", n: RoundNumber = 1, decisionId: DecisionId = "a", toneId: ToneId = "direct_professional") =>
  buildCuratedReply(getFixture(role, n), { decisionId, toneId, preferProse: true });

type Step = unknown | Error | ((request: ModelRequest) => Promise<unknown>);

/** A handler with a scripted model. Every step is one provider attempt. */
export function harness({ env = LIVE_ENV, steps = [], limits = [] }: { env?: Record<string, string>; steps?: Step[]; limits?: LimitDecision[] } = {}) {
  const config = configFrom(env);
  const calls: ModelRequest[] = [];
  const reservations: { exerciseId: string; clientHash: string }[] = [];
  const logs: OperationLog[] = [];
  const clock = { now: NOW };
  const deps: HandlerDeps = {
    config,
    adapter: {
      name: "fake",
      async complete(request) {
        const step = steps[calls.length];
        calls.push(request);
        if (step instanceof Error) throw step;
        const json = typeof step === "function" ? await step(request) : step;
        return { json, inputTokens: 100, outputTokens: 50 };
      },
    },
    limiter: {
      async reserve(input) {
        reservations.push(input);
        return limits[reservations.length - 1] ?? { allowed: true };
      },
    },
    now: () => clock.now,
    newId: () => "ABCDEF12-0000-4000-8000-000000000000",
    log: (entry) => logs.push(entry),
  };
  const handler = createHandler(deps);
  const send = async (path: string, body: unknown, init: { method?: string; headers?: Record<string, string>; raw?: string } = {}) => {
    const method = init.method ?? "POST";
    const response = await handler(
      new Request(`https://project.example/functions/v1/reply-test${path}`, {
        method,
        headers: { origin: ORIGIN, "content-type": "application/json", "x-forwarded-for": "203.0.113.9", ...init.headers },
        body: method === "POST" ? init.raw ?? JSON.stringify(body) : undefined,
      }),
    );
    const text = await response.text();
    return { status: response.status, headers: response.headers, text, json: text ? JSON.parse(text) : null };
  };
  const round = (over: Record<string, unknown> = {}) => send("/round", { exerciseId: EXERCISE, roleId: "general", roundNumber: 1, requestId: "r1", ...over });
  const reply = (roundToken: string, over: Record<string, unknown> = {}) =>
    send("/reply", { exerciseId: EXERCISE, roundToken, decisionId: "a", toneId: "direct_professional", preferProse: true, requestId: "r2", ...over });
  return { calls, reservations, logs, clock, send, round, reply };
}
