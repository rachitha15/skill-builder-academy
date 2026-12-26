import { readConfig } from "../../../supabase/functions/_shared/reply-test/config";
import type { StyleInput } from "../../../supabase/functions/_shared/reply-test/contract";
import { createHandler } from "../../../supabase/functions/_shared/reply-test/handler";
import type { HandlerDeps, OperationLog } from "../../../supabase/functions/_shared/reply-test/handler";
import type { LimitDecision } from "../../../supabase/functions/_shared/reply-test/limiter";
import type { ModelRequest } from "../../../supabase/functions/_shared/reply-test/model-adapter";
import { DEFAULT_PREFERENCES } from "../../../supabase/functions/_shared/reply-test/style";

// jsdom has no AbortSignal.timeout. Deno, where this code runs, does.
AbortSignal.timeout ??= (ms: number) => {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
};

export const SECRET = "test-hash-secret-that-is-long-enough";
export const SESSION = "3f2b8c1e-5a4d-4c6b-9e7f-0123456789ab";
export const ORIGIN = "https://untutorial.in";
export const NOW = Date.UTC(2027, 0, 5, 9, 0, 0);

/** Invented for these tests. Nobody wrote it. */
export const SAMPLE = `Hi Zorblax,

The kettle order for Quimby is late. I'd rather swap the supplier than wait. Can you say yes by lunch? I'll send the forms once you do.

Cheers,
Pim`;
export const styleInput = (over: Partial<StyleInput> = {}): StyleInput => ({
  goal: "decide", preferences: DEFAULT_PREFERENCES, dislikes: "", rules: "", samples: [SAMPLE], ...over,
});
/** What a well-behaved model would return. */
export const GOOD_OUTPUT = {
  styleRules: ["Open with the problem.", "State a preference, then ask one direct question."],
  sampleReply:
    "Hi Maya,\n\nThree sections are ready, but our financial figures don't match Finance's and there's no date for a fix. Would you rather present those three or postpone? I'll update you by 10 AM tomorrow.\n\nThanks,",
};

export const LIVE_ENV: Record<string, string> = {
  REPLY_TEST_MODE: "live",
  REPLY_TEST_PROVIDER: "groq",
  REPLY_TEST_API_KEY: "test-provider-key",
  REPLY_TEST_HASH_SECRET: SECRET,
  REPLY_TEST_DAILY_LIVE_CALLS: "50",
  SUPABASE_URL: "https://project.example",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
};
export const configFrom = (env: Record<string, string>) => readConfig((name) => env[name]);

type Step = unknown | Error | ((request: ModelRequest) => Promise<unknown>);

/** A handler with a scripted model. Every step is one provider call. */
export function harness({ env = LIVE_ENV, steps = [], limits = [] }: { env?: Record<string, string>; steps?: Step[]; limits?: LimitDecision[] } = {}) {
  const calls: ModelRequest[] = [];
  const reservations: { sessionId: string; clientHash: string }[] = [];
  const logs: OperationLog[] = [];
  const deps: HandlerDeps = {
    config: configFrom(env),
    adapter: {
      name: "fake",
      async complete(request) {
        const step = steps[calls.length];
        calls.push(request);
        if (step instanceof Error) throw step;
        return { json: typeof step === "function" ? await step(request) : step, inputTokens: 100, outputTokens: 50 };
      },
    },
    limiter: {
      async reserve(input) {
        reservations.push(input);
        return limits[reservations.length - 1] ?? { allowed: true };
      },
    },
    now: () => NOW,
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
  const style = (over: Record<string, unknown> = {}) => send("/style", { sessionId: SESSION, provider: "groq", ...styleInput(), ...over });
  return { calls, reservations, logs, send, style };
}
