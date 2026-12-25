import { describe, expect, it, vi } from "vitest";
import { replyResponseSchema, roundResponseSchema, safeErrorSchema } from "../../../supabase/functions/_shared/reply-test/contract";
import type { EnvelopePayload } from "../../../supabase/functions/_shared/reply-test/envelope";
import { ENVELOPE_TTL_SECONDS, keyedHash, signEnvelope, verifyEnvelope } from "../../../supabase/functions/_shared/reply-test/envelope";
import { createSupabaseLimiter } from "../../../supabase/functions/_shared/reply-test/limiter";
import { ModelError, createAnthropicAdapter } from "../../../supabase/functions/_shared/reply-test/model-adapter";
import { REPLY_OUTPUT_SCHEMA, ROUND_OUTPUT_SCHEMA } from "../../../supabase/functions/_shared/reply-test/prompts";
import { EXERCISE, LIVE_ENV, NOW, OTHER_EXERCISE, SECRET, configFrom, harness, modelReply, modelRound } from "./helpers";

const CURATED_ENV = { REPLY_TEST_SIGNING_SECRET: SECRET };
const NOW_S = NOW / 1000;

describe("configuration fails closed", () => {
  it("is curated with nothing set, and live with everything set", () => {
    expect(configFrom({}).live).toBeNull();
    expect(configFrom(LIVE_ENV).live).toMatchObject({ dailyLimit: 50, sessionLimit: 6, ipHourlyLimit: 20 });
  });
  it.each(Object.keys(LIVE_ENV))("stays curated without %s", (name) => {
    const { [name]: _drop, ...env } = LIVE_ENV;
    const config = configFrom(env);
    expect(config.live).toBeNull();
    expect(config.liveBlockedBy).toContain(name);
  });
  it.each([
    ["REPLY_TEST_MODE", "LIVE!"], ["REPLY_TEST_PROVIDER", "other"], ["REPLY_TEST_DAILY_LIVE_CALLS", "0"], ["REPLY_TEST_DAILY_LIVE_CALLS", "-1"],
    ["REPLY_TEST_DAILY_LIVE_CALLS", "lots"], ["REPLY_TEST_SIGNING_SECRET", "short"], ["REPLY_TEST_SESSION_MAX_LIVE_CALLS", "7"],
    ["REPLY_TEST_MODEL_TIMEOUT_MS", "999999"], ["REPLY_TEST_EFFORT", "max"],
  ])("stays curated with %s=%s", (name, value) => {
    const config = configFrom({ ...LIVE_ENV, [name]: value });
    expect(config.live).toBeNull();
    expect(JSON.stringify(config.liveBlockedBy)).not.toContain(value.length > 3 ? value : "\u0000");
  });
  it("does not reuse the course functions' key", () => {
    const { REPLY_TEST_API_KEY: _drop, ...env } = LIVE_ENV;
    expect(configFrom({ ...env, ANTHROPIC_API_KEY: "course-key" }).live).toBeNull();
  });
  it("ignores wildcard origins", () => {
    expect(configFrom({ REPLY_TEST_ALLOWED_ORIGINS: "*, https://ok.example, javascript:x" }).allowedOrigins).toContain("https://ok.example");
    expect(configFrom({ REPLY_TEST_ALLOWED_ORIGINS: "*, https://ok.example" }).allowedOrigins).not.toContain("*");
  });
});

describe("signed envelope", () => {
  const payload: EnvelopePayload = {
    v: 1, exerciseId: EXERCISE, roleId: "general", scenarioType: "manager_update", roundNumber: 1, templateId: "general-update-v1",
    templateVersion: 1, mode: "curated", iat: NOW_S, exp: NOW_S + ENVELOPE_TTL_SECONDS,
  };
  const verify = (token: string, exercise = EXERCISE, at = NOW_S, secret = SECRET) => verifyEnvelope(token, secret, exercise, at);
  it("round-trips", async () => expect(await verify(await signEnvelope(payload, SECRET))).toEqual({ ok: true, payload }));
  it("rejects tampering, the wrong key, the wrong exercise and an expired token", async () => {
    const token = await signEnvelope(payload, SECRET);
    const [v, , mac] = token.split(".");
    const forged = btoa(JSON.stringify({ ...payload, roleId: "finance" })).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
    expect(await verify(`${v}.${forged}.${mac}`)).toEqual({ ok: false, reason: "bad_signature" });
    expect(await verify(token, EXERCISE, NOW_S, `${SECRET}x`)).toEqual({ ok: false, reason: "bad_signature" });
    expect(await verify(token, OTHER_EXERCISE)).toEqual({ ok: false, reason: "wrong_exercise" });
    expect(await verify(token, EXERCISE, payload.exp)).toEqual({ ok: false, reason: "expired" });
    for (const junk of ["", "v1.a.b", "v2.x.y", "a".repeat(30_000)]) expect(await verify(junk)).toEqual({ ok: false, reason: "malformed" });
  });
  it("hashes addresses with the key", async () => {
    const hash = await keyedHash("203.0.113.9", SECRET);
    expect(hash).not.toContain("203");
    expect(hash).not.toBe(await keyedHash("203.0.113.9", `${SECRET}x`));
  });
});

describe("curated mode", () => {
  it("serves both endpoints without touching the model or the limiter", async () => {
    const h = harness({ env: CURATED_ENV });
    const round = await h.round();
    expect(round.status).toBe(200);
    expect(roundResponseSchema.safeParse(round.json).success).toBe(true);
    expect(round.json.mode).toBe("curated");
    const reply = await h.reply(round.json.roundToken);
    expect(replyResponseSchema.safeParse(reply.json).success).toBe(true);
    expect(reply.json.mode).toBe("curated");
    expect(h.calls).toHaveLength(0);
    expect(h.reservations).toHaveLength(0);
  });
  it("returns 503 when signing isn't configured", async () => {
    const { status, json } = await harness({ env: {} }).round();
    expect(status).toBe(503);
    expect(json.code).toBe("TEMPORARY_UNAVAILABLE");
  });
});

describe("live mode", () => {
  it("labels valid output live, and pins facts and strategies on the server", async () => {
    const h = harness({ steps: [{ ...modelRound(), scenario: { facts: [] } }, modelReply()] });
    const round = await h.round();
    expect(round.json.mode).toBe("live");
    expect(round.json.round.scenario.facts).toHaveLength(4);
    const reply = await h.reply(round.json.roundToken);
    expect(reply.json.mode).toBe("live");
    expect(h.calls).toHaveLength(2);
    expect(h.reservations).toHaveLength(2);
    expect(h.reservations[0].clientHash).not.toContain("203.0.113.9");
  });
  it("repairs once, telling the model which checks failed", async () => {
    const bad = modelRound();
    bad.aiInsight = "Finance will confirm by Friday at 3 PM.";
    const h = harness({ steps: [bad, modelRound()] });
    expect((await h.round()).json.mode).toBe("live");
    expect(h.calls).toHaveLength(2);
    expect(h.calls[1].user).toContain("invented_specifics");
    expect(h.logs[0]).toMatchObject({ outcome: "live_repaired", attempts: 2 });
  });
  it.each<[string, unknown[], number]>([
    ["invalid output twice", [{}, {}], 2],
    ["broken JSON twice", [new ModelError("invalid_json"), new ModelError("invalid_json")], 2],
    ["a timeout", [new ModelError("timeout")], 1],
    ["a provider rate limit", [new ModelError("rate_limited")], 1],
    ["a provider error", [new ModelError("upstream")], 1],
    ["a refusal", [new ModelError("refusal")], 1],
    ["truncated output", [new ModelError("truncated")], 1],
    ["an unexpected throw", [new Error("boom: secret detail")], 1],
  ])("falls back to labelled curated content after %s", async (_name, steps, attempts) => {
    const h = harness({ steps });
    const { status, json, text } = await h.round();
    expect(status).toBe(200);
    expect(json.mode).toBe("curated");
    expect(roundResponseSchema.safeParse(json).success).toBe(true);
    expect(h.calls).toHaveLength(attempts);
    expect(text).not.toContain("boom");
    expect(JSON.stringify(h.logs)).not.toContain("boom");
  });
  it.each(["daily", "session", "ip", "unavailable"] as const)("makes no provider call when the %s limit says no", async (reason) => {
    const h = harness({ steps: [modelRound()], limits: [{ allowed: false, reason }] });
    expect((await h.round()).json.mode).toBe("curated");
    expect(h.calls).toHaveLength(0);
    expect(h.logs[0].outcome).toBe(`limited_${reason}`);
  });
  it("counts the repair attempt against the limit too", async () => {
    const h = harness({ steps: [{}, modelRound()], limits: [{ allowed: true }, { allowed: false, reason: "daily" }] });
    expect((await h.round()).json.mode).toBe("curated");
    expect(h.calls).toHaveLength(1);
  });
  it("keeps a live scenario when only the reply fails", async () => {
    const live = modelRound();
    live.baseline = live.baseline.replace("Hi,", "Hello there,");
    const h = harness({ steps: [live, new ModelError("timeout")] });
    const round = await h.round();
    const reply = await h.reply(round.json.roundToken);
    expect(round.json.mode).toBe("live");
    expect(reply.json.mode).toBe("curated");
    for (const c of reply.json.reply.changes) if (c.before) expect(round.json.round.baseline).toContain(c.before);
  });
  it("still sends a valid fallback when the live draft's problems are all omissions", async () => {
    const live = modelRound();
    live.audit = live.audit.slice(0, 2).map((a, i) => ({ ...a, quote: null, tag: i ? "missing_next_step" : "missing_recipient_need", factIds: ["f1"] }));
    const h = harness({ steps: [live, new ModelError("timeout")] });
    const round = await h.round();
    expect(round.json.mode).toBe("live");
    const reply = await h.reply(round.json.roundToken);
    expect(replyResponseSchema.safeParse(reply.json).success).toBe(true);
  });
  it("logs the tokens of answers it had to throw away", async () => {
    const h = harness({ steps: [new ModelError("truncated", { inputTokens: 2600, outputTokens: 1600 })] });
    await h.round();
    expect(h.logs[0]).toMatchObject({ outcome: "model_truncated", inputTokens: 2600, outputTokens: 1600 });
  });
  it("logs no message text, tokens, ids or addresses", async () => {
    const h = harness({ steps: [modelRound(), modelReply()] });
    const round = await h.round();
    await h.reply(round.json.roundToken);
    const logs = JSON.stringify(h.logs);
    for (const secret of [EXERCISE, "203.0.113", round.json.roundToken, "draft is ready", LIVE_ENV.REPLY_TEST_API_KEY, SECRET]) expect(logs).not.toContain(secret);
  });
});

describe("request handling", () => {
  it.each<[string, Parameters<ReturnType<typeof harness>["send"]>, number]>([
    ["another origin", ["/round", {}, { headers: { origin: "https://evil.example" } }], 403],
    ["GET", ["/round", null, { method: "GET" }], 405],
    ["an unknown path", ["/admin", {}], 404],
    ["a form post", ["/round", {}, { headers: { "content-type": "text/plain" } }], 415],
    ["a huge body", ["/round", {}, { raw: `{"a":"${"x".repeat(25_000)}"}` }], 413],
    ["oversized fields", ["/round", { note: "x".repeat(4_000) }], 413],
    ["broken JSON", ["/round", {}, { raw: "{" }], 400],
    ["an array", ["/round", []], 400],
    ["extra fields", ["/round", { exerciseId: EXERCISE, roleId: "general", roundNumber: 1, requestId: "r", facts: ["x"] }], 400],
  ])("refuses %s", async (_name, args, status) => {
    const h = harness();
    const response = await h.send(...args);
    expect(response.status).toBe(status);
    expect(safeErrorSchema.safeParse(response.json).success).toBe(true);
    expect(h.calls).toHaveLength(0);
  });
  it("answers preflight for allowed origins only, and never with a wildcard", async () => {
    const h = harness();
    const ok = await h.send("/round", null, { method: "OPTIONS" });
    expect([ok.status, ok.headers.get("access-control-allow-origin")]).toEqual([204, "https://untutorial.in"]);
    const no = await h.send("/round", null, { method: "OPTIONS", headers: { origin: "https://evil.example" } });
    expect([no.status, no.headers.get("access-control-allow-origin")]).toEqual([403, null]);
  });
  it("requires a matching first round for a transfer", async () => {
    const h = harness({ env: CURATED_ENV });
    const first = await h.round();
    const second = await h.round({ roundNumber: 2, previousRoundToken: first.json.roundToken });
    expect(second.json.round.scenario.roundNumber).toBe(2);
    expect((await h.round({ roundNumber: 2, roleId: "finance", previousRoundToken: first.json.roundToken })).status).toBe(400);
    expect((await h.round({ roundNumber: 2, previousRoundToken: second.json.roundToken })).status).toBe(400);
    expect((await h.round({ roundNumber: 2, exerciseId: OTHER_EXERCISE, previousRoundToken: first.json.roundToken })).status).toBe(400);
  });
  it("returns 410 for an expired round and 400 for a forged one", async () => {
    const h = harness({ env: CURATED_ENV });
    const { json } = await h.round();
    expect((await h.reply(`${json.roundToken.slice(0, -2)}AA`)).status).toBe(400);
    h.clock.now += (ENVELOPE_TTL_SECONDS + 1) * 1000;
    expect(await h.reply(json.roundToken)).toMatchObject({ status: 410, json: { code: "EXPIRED_ROUND" } });
  });
});

describe("limiter", () => {
  const make = (fetch: unknown) =>
    createSupabaseLimiter({ supabaseUrl: "https://p.example", serviceRoleKey: "k", dailyLimit: 5, sessionLimit: 6, ipHourlyLimit: 20, fetch: fetch as typeof globalThis.fetch })
      .reserve({ exerciseId: EXERCISE, clientHash: "h" });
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

describe("model adapter", () => {
  const run = (response: () => Response | Promise<Response>, signal = new AbortController().signal, effort: "low" | null = "low") => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => response());
    const adapter = createAnthropicAdapter({ apiKey: "k", model: "m", effort, fetch: fetch as unknown as typeof globalThis.fetch });
    return { fetch, result: adapter.complete({ system: "s", user: "u", schema: { type: "object" }, maxTokens: 900, signal }) };
  };
  const message = (over: object = {}) => Response.json({ stop_reason: "end_turn", content: [{ type: "thinking" }, { type: "text", text: '{"a":1}' }], usage: { input_tokens: 3, output_tokens: 4 }, ...over });
  it("asks for structured output with a token cap and reads the text block", async () => {
    const { fetch, result } = run(() => message());
    expect(await result).toEqual({ json: { a: 1 }, inputTokens: 3, outputTokens: 4 });
    const body = JSON.parse(fetch.mock.calls[0][1].body as string);
    expect(body).toMatchObject({ max_tokens: 900, output_config: { effort: "low", format: { type: "json_schema" } } });
    expect(body.tools).toBeUndefined();
  });
  it.each<[string, () => Response, string]>([
    ["429", () => new Response("details", { status: 429 }), "rate_limited"],
    ["500", () => new Response("details", { status: 500 }), "upstream"],
    ["404", () => new Response("details", { status: 404 }), "rejected"],
    ["a refusal", () => message({ stop_reason: "refusal" }), "refusal"],
    ["max_tokens", () => message({ stop_reason: "max_tokens" }), "truncated"],
    ["broken JSON", () => message({ content: [{ type: "text", text: "{" }] }), "invalid_json"],
    ["schema failure", () => message({ stop_reason: "schema_enforcement_failed" }), "invalid_json"],
  ])("maps %s to a safe code", async (_name, response, kind) => {
    const error = await run(response).result.catch((e) => e);
    expect(error).toBeInstanceOf(ModelError);
    expect([error.kind, error.message]).toEqual([kind, kind]);
    expect(error.usage.outputTokens).toBe(["rate_limited", "upstream", "rejected"].includes(kind) ? 0 : 4);
  });
  it("reports an aborted request as a timeout", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(run(() => { throw new Error("aborted"); }, controller.signal).result).rejects.toMatchObject({ kind: "timeout" });
  });
  it("uses strict object schemas throughout", () => {
    const walk = (node: unknown): void => {
      if (!node || typeof node !== "object") return;
      const o = node as Record<string, unknown>;
      if (o.type === "object") {
        expect(o.additionalProperties).toBe(false);
        expect(o.required).toEqual(Object.keys(o.properties as object));
      }
      Object.values(o).forEach(walk);
    };
    walk(ROUND_OUTPUT_SCHEMA);
    walk(REPLY_OUTPUT_SCHEMA);
  });
});
