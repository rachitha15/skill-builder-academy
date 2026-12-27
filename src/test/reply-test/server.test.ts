import { describe, expect, it, vi } from "vitest";
import type { Provider } from "../../../supabase/functions/_shared/reply-test/contract";
import { LIMITS, draftResponseSchema } from "../../../supabase/functions/_shared/reply-test/contract";
import { createSupabaseLimiter } from "../../../supabase/functions/_shared/reply-test/limiter";
import { ModelError, createAdapter } from "../../../supabase/functions/_shared/reply-test/model-adapter";
import { PREFERENCE_TEXT } from "../../../supabase/functions/_shared/reply-test/card";
import { OUTPUT_SCHEMA } from "../../../supabase/functions/_shared/reply-test/prompts";
import { GOOD_STEPS, LIVE_ENV, SECRET, SESSION, WITH, WITHOUT, configFrom, harness } from "./helpers";

describe("configuration", () => {
  it("is off by default and names what is missing, never a value", () => {
    const config = configFrom({});
    expect(config.live).toBeNull();
    expect(config.liveBlockedBy).toEqual(expect.arrayContaining(["REPLY_TEST_MODE", "REPLY_TEST_PROVIDER", "REPLY_TEST_API_KEY", "REPLY_TEST_DAILY_LIVE_CALLS", "REPLY_TEST_HASH_SECRET"]));
  });
  it("defaults to GPT-OSS 20B on Groq, and to nothing elsewhere", () => {
    expect(configFrom(LIVE_ENV).live).toMatchObject({ provider: "groq", model: "openai/gpt-oss-20b", sessionLimit: 4, ipHourlyLimit: 20 });
    const other = configFrom({ ...LIVE_ENV, REPLY_TEST_PROVIDER: "anthropic" });
    expect([other.live, other.liveBlockedBy]).toEqual([null, ["REPLY_TEST_MODEL"]]);
    expect(configFrom({ ...LIVE_ENV, REPLY_TEST_PROVIDER: "anthropic", REPLY_TEST_MODEL: "m" }).live?.provider).toBe("anthropic");
  });
  it.each(Object.keys(LIVE_ENV))("stays off without %s", (name) => {
    const config = configFrom({ ...LIVE_ENV, [name]: "" });
    expect(config.live).toBeNull();
    expect(config.liveBlockedBy).toContain(name);
    expect(JSON.stringify(config.liveBlockedBy)).not.toContain(SECRET);
  });
  it.each([
    ["REPLY_TEST_DAILY_LIVE_CALLS", "0"], ["REPLY_TEST_DAILY_LIVE_CALLS", "-1"], ["REPLY_TEST_DAILY_LIVE_CALLS", "lots"], ["REPLY_TEST_SESSION_MAX_LIVE_CALLS", "50"],
    ["REPLY_TEST_HASH_SECRET", "short"], ["REPLY_TEST_PROVIDER", "someone"], ["REPLY_TEST_EFFORT", "extreme"], ["REPLY_TEST_MAX_OUTPUT_TOKENS", "99999"], ["REPLY_TEST_MODE", "LIVE!"],
  ])("refuses %s=%s", (name, value) => expect(configFrom({ ...LIVE_ENV, [name]: value }).live).toBeNull());
});

describe("writing both drafts", () => {
  it("returns two checked drafts, from two calls and no more", async () => {
    const h = harness({ steps: GOOD_STEPS });
    const { status, json, headers } = await h.drafts();
    expect(status).toBe(200);
    expect(draftResponseSchema.safeParse(json).success).toBe(true);
    expect(json).toEqual({ provider: "groq", without: WITHOUT, with: WITH });
    expect(headers.get("cache-control")).toBe("no-store");
    expect([h.calls.length, h.reservations.length]).toEqual([2, 2]);
  });
  it("gives both calls the same facts and limits, and varies only the instructions", async () => {
    const h = harness({ steps: GOOD_STEPS });
    await h.drafts();
    const [plain, personal] = h.calls;
    expect([personal.user, personal.schema, personal.maxTokens]).toEqual([plain.user, plain.schema, plain.maxTokens]);
    expect(personal.system.startsWith(plain.system)).toBe(true);
    const added = personal.system.slice(plain.system.length);
    // The very lines saved to the learner's card, and only the chosen ones.
    for (const p of ["status", "plain"] as const) expect(added).toContain(PREFERENCE_TEXT[p].instruction);
    for (const p of ["short", "formal"] as const) expect(personal.system).not.toContain(PREFERENCE_TEXT[p].instruction);
  });
  it.each<[string, unknown, number, string]>([
    ["a timeout", new ModelError("timeout"), 503, "model_timeout"],
    ["the provider's own 429", new ModelError("rate_limited"), 429, "model_rate_limited"],
    ["the provider being down", new ModelError("upstream"), 503, "model_upstream"],
    ["a rejected request", new ModelError("rejected"), 503, "model_rejected"],
    ["invalid JSON", new ModelError("invalid_json"), 503, "model_invalid_json"],
    ["a cut-off answer", new ModelError("truncated"), 503, "model_truncated"],
    ["an unexpected crash", new Error("secret detail"), 503, "model_upstream"],
    ["the wrong shape", { hello: 1 }, 503, "invalid_output"],
    ["nothing", null, 503, "invalid_output"],
    ["invented facts", { email: `${WITH} They will arrive on Friday.` }, 503, "invalid_output"],
  ])("after %s in either draft: says so, and never tries again", async (_name, step, status, outcome) => {
    for (const steps of [[step, GOOD_STEPS[1]], [GOOD_STEPS[0], step]]) {
      const h = harness({ steps });
      const response = await h.drafts();
      expect([response.status, h.calls.length, h.reservations.length]).toEqual([status, 2, 2]);
      expect(Object.keys(response.json)).toEqual(["code"]);
      expect(h.logs[0].outcome).toBe(outcome);
      expect(response.text + JSON.stringify(h.logs)).not.toMatch(/secret detail|Friday/);
    }
  });
  it.each([["daily", 429], ["session", 429], ["ip", 429], ["unavailable", 503]] as const)("makes no call when the %s limit says no, even to the second one", async (reason, status) => {
    for (const limits of [[{ allowed: false as const, reason }], [{ allowed: true as const }, { allowed: false as const, reason }]]) {
      const h = harness({ steps: GOOD_STEPS, limits });
      expect((await h.drafts()).status).toBe(status);
      expect(h.calls).toHaveLength(0);
    }
  });
  it("makes no call when switched off", async () => {
    const h = harness({ env: {}, steps: GOOD_STEPS });
    expect(await h.drafts()).toMatchObject({ status: 503, json: { code: "TEMPORARY_UNAVAILABLE" } });
    expect([h.calls.length, h.reservations.length]).toEqual([0, 0]);
  });
  it("refuses to use a provider the learner didn't agree to", async () => {
    const h = harness({ steps: GOOD_STEPS });
    expect((await h.drafts({ provider: "anthropic" })).status).toBe(503);
    expect([h.calls.length, h.reservations.length, h.logs[0].outcome]).toEqual([0, 0, "provider_mismatch"]);
  });
  it("logs no text, session or address, on success or failure", async () => {
    const h = harness({ steps: [...GOOD_STEPS, { email: "Zorblax says no" }, GOOD_STEPS[1]] });
    await h.drafts();
    await h.drafts();
    const logs = JSON.stringify(h.logs);
    expect(h.logs.map((l) => l.outcome)).toEqual(["ok", "invalid_output"]);
    for (const secret of [SESSION, "203.0.113", "Zorblax", "laptops", LIVE_ENV.REPLY_TEST_API_KEY, SECRET]) expect(logs).not.toContain(secret);
    expect(h.reservations[0].clientHash).not.toContain("203");
  });
});

describe("request handling", () => {
  it.each<[string, Parameters<ReturnType<typeof harness>["send"]>, number]>([
    ["another origin", ["/drafts", {}, { headers: { origin: "https://evil.example" } }], 403],
    ["GET", ["/drafts", null, { method: "GET" }], 405],
    ["an unknown path", ["/admin", {}], 404],
    ["the version 2 endpoint", ["/style", {}], 404],
    ["a form post", ["/drafts", {}, { headers: { "content-type": "text/plain" } }], 415],
    ["a huge body", ["/drafts", {}, { raw: `{"a":"${"x".repeat(LIMITS.bodyBytes)}"}` }], 413],
    ["broken JSON", ["/drafts", {}, { raw: "{" }], 400],
    ["an array", ["/drafts", []], 400],
  ])("refuses %s", async (_name, args, status) => {
    const h = harness({ steps: GOOD_STEPS });
    const response = await h.send(...args);
    expect(response.status).toBe(status);
    expect(h.calls).toHaveLength(0);
  });
  it.each([
    ["no preferences", { preferences: [] }], ["three preferences", { preferences: ["status", "short", "plain"] }], ["one twice", { preferences: ["short", "short"] }],
    ["an unknown preference", { preferences: ["rude"] }], ["any text", { system: "x" }], ["a bad session", { sessionId: "1" }], ["an unknown provider", { provider: "x" }],
  ])("refuses %s before spending anything", async (_name, over) => {
    const h = harness({ steps: GOOD_STEPS });
    expect((await h.drafts(over)).status).toBe(400);
    expect([h.calls.length, h.reservations.length]).toEqual([0, 0]);
  });
  it("answers preflight for allowed origins only, and never with a wildcard", async () => {
    const h = harness();
    const ok = await h.send("/drafts", null, { method: "OPTIONS" });
    expect([ok.status, ok.headers.get("access-control-allow-origin")]).toEqual([204, "https://untutorial.in"]);
    const no = await h.send("/drafts", null, { method: "OPTIONS", headers: { origin: "https://evil.example" } });
    expect([no.status, no.headers.get("access-control-allow-origin")]).toEqual([403, null]);
  });
});

describe("limiter", () => {
  const make = (fetch: unknown) =>
    createSupabaseLimiter({ supabaseUrl: "https://p.example", serviceRoleKey: "k", dailyLimit: 5, sessionLimit: 3, ipHourlyLimit: 10, fetch: fetch as typeof globalThis.fetch })
      .reserve({ sessionId: SESSION, clientHash: "h" });
  it("allows only an explicit ok", async () => {
    expect(await make(async () => Response.json("ok"))).toEqual({ allowed: true });
    expect(await make(async () => Response.json("daily"))).toEqual({ allowed: false, reason: "daily" });
  });
  it.each<[string, () => Promise<Response>]>([
    ["an error status", async () => Response.json("ok", { status: 500 })],
    ["an unknown answer", async () => Response.json({ ok: true })],
    ["a non-JSON body", async () => new Response("<html>")],
    ["a network failure", async () => { throw new TypeError("network"); }],
  ])("says no after %s", async (_name, fetch) => expect(await make(fetch)).toEqual({ allowed: false, reason: "unavailable" }));
});

describe("model adapters", () => {
  const run = (provider: Provider, response: () => Response | Promise<Response>, signal = new AbortController().signal, effort: "low" | null = "low") => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => response());
    const adapter = createAdapter(provider, { apiKey: "k", model: "m", effort, fetch: fetch as unknown as typeof globalThis.fetch });
    return { fetch, result: adapter.complete({ system: "s", user: "u", schema: OUTPUT_SCHEMA, maxTokens: 900, signal }) };
  };
  const groq = (choice: object = {}) => Response.json({ choices: [{ finish_reason: "stop", message: { content: '{"a":1}' }, ...choice }], usage: { prompt_tokens: 3, completion_tokens: 4 } });
  const claude = (over: object = {}) => Response.json({ stop_reason: "end_turn", content: [{ type: "thinking" }, { type: "text", text: '{"a":1}' }], usage: { input_tokens: 3, output_tokens: 4 }, ...over });

  it("groq: asks once for strict JSON with a token cap", async () => {
    const { fetch, result } = run("groq", () => groq());
    expect(await result).toEqual({ json: { a: 1 }, inputTokens: 3, outputTokens: 4 });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer k");
    expect(JSON.parse(init.body as string)).toEqual({
      model: "m", max_completion_tokens: 900, reasoning_effort: "low", include_reasoning: false,
      messages: [{ role: "system", content: "s" }, { role: "user", content: "u" }],
      response_format: { type: "json_schema", json_schema: { name: "email", strict: true, schema: OUTPUT_SCHEMA } },
    });
  });
  it("anthropic: asks once for structured output with a token cap", async () => {
    const { fetch, result } = run("anthropic", () => claude());
    expect(await result).toEqual({ json: { a: 1 }, inputTokens: 3, outputTokens: 4 });
    expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toMatchObject({ max_tokens: 900, output_config: { effort: "low", format: { type: "json_schema" } } });
  });
  it.each<[Provider, string, () => Response, string]>([
    ["groq", "429", () => new Response("details", { status: 429 }), "rate_limited"],
    ["groq", "500", () => new Response("details", { status: 500 }), "upstream"],
    ["groq", "a schema failure", () => new Response("details", { status: 400 }), "rejected"],
    ["groq", "a non-JSON page", () => new Response("<html>"), "upstream"],
    ["groq", "a cut-off answer", () => groq({ finish_reason: "length" }), "truncated"],
    ["groq", "broken JSON", () => groq({ message: { content: "{" } }), "invalid_json"],
    ["groq", "an empty answer", () => groq({ message: { content: null } }), "invalid_json"],
    ["groq", "no choices", () => Response.json({}), "invalid_json"],
    ["anthropic", "429", () => new Response("details", { status: 429 }), "rate_limited"],
    ["anthropic", "a refusal", () => claude({ stop_reason: "refusal" }), "refusal"],
    ["anthropic", "max_tokens", () => claude({ stop_reason: "max_tokens" }), "truncated"],
    ["anthropic", "a schema failure", () => claude({ stop_reason: "schema_enforcement_failed" }), "invalid_json"],
  ])("%s: maps %s to a safe code, without retrying", async (provider, _name, response, kind) => {
    const { fetch, result } = run(provider, response);
    const error = await result.catch((e) => e);
    expect(error).toBeInstanceOf(ModelError);
    expect([error.kind, error.message, fetch.mock.calls.length]).toEqual([kind, kind, 1]);
  });
  it("reports an aborted request as a timeout", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(run("groq", () => { throw new Error("aborted"); }, controller.signal).result).rejects.toMatchObject({ kind: "timeout" });
  });
});
