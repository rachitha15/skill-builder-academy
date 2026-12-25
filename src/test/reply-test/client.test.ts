import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STYLE_PATTERNS, STYLE_TAGS } from "@/features/reply-test/core";
import { createAnalytics, durationBucket, sanitize, sourceFrom } from "@/features/reply-test/analytics";
import { buildInstruction, buildPlaybook } from "@/features/reply-test/playbook";
import { ServiceError, createLiveService, curatedReply, curatedRound } from "@/features/reply-test/service";
import type { ExerciseState } from "@/features/reply-test/state-machine";
import { STORAGE_KEY, createInitialState, loadState, positionOf, reachable, reducer, replyIsCurrent, saveState } from "@/features/reply-test/state-machine";
import { renderReplyTestHtml } from "@/features/reply-test/static-page";
import { EXERCISE, NOW, harness, modelReply, modelRound } from "./helpers";

function atReveal(): ExerciseState {
  const round = curatedRound({ roleId: "finance", roundNumber: 1 });
  let s = reducer(createInitialState(EXERCISE), { type: "SET_ROLE", roleId: "finance" });
  s = reducer(s, { type: "BEGIN", exerciseId: EXERCISE, now: NOW });
  s = reducer(s, { type: "REQUEST", op: "round", requestId: "1", roundNumber: 1 });
  s = reducer(s, { type: "ROUND_READY", requestId: "1", result: round });
  s = reducer(s, { type: "GO_TO", position: 2 });
  s = reducer(s, { type: "SET_DECISION", decisionId: "b" });
  s = reducer(s, { type: "REQUEST", op: "reply", requestId: "2", roundNumber: 1 });
  return reducer(s, { type: "REPLY_READY", requestId: "2", result: curatedReply({ round, decisionId: "b", toneId: s.toneId, preferProse: s.preferProse }) });
}

describe("state machine", () => {
  it("walks to the reveal and keeps choices when going back", () => {
    const s = atReveal();
    expect(s.position).toBe(positionOf(1, "reveal"));
    const back = reducer(s, { type: "GO_TO", position: 2 });
    expect(back.rounds[1]?.decisionId).toBe("b");
    expect(replyIsCurrent(back)).toBe(true);
  });
  it("drops the reply when a decision, tone or list choice changes", () => {
    const back = reducer(atReveal(), { type: "GO_TO", position: 2 });
    for (const action of [
      { type: "SET_DECISION", decisionId: "a" }, { type: "SET_TONE", toneId: "formal_precise" }, { type: "SET_PROSE", preferProse: false },
    ] as const) expect(reducer(back, action).rounds[1]?.reply).toBeNull();
  });
  it("keeps each round's voice with its own reply", () => {
    let s = reducer(atReveal(), { type: "REQUEST", op: "round", requestId: "3", roundNumber: 2 });
    s = reducer(s, { type: "ROUND_READY", requestId: "3", result: curatedRound({ roleId: "finance", roundNumber: 2 }) });
    s = reducer(s, { type: "SET_TONE", toneId: "warm_conversational" });
    expect([s.rounds[1]?.toneId, s.rounds[2]?.toneId]).toEqual(["direct_professional", "warm_conversational"]);
    expect(replyIsCurrent(reducer(s, { type: "GO_TO", position: 2 }))).toBe(true);
    // Changing the first decision closes off the second round until there's a reply again.
    const changed = reducer(reducer(s, { type: "GO_TO", position: 2 }), { type: "SET_DECISION", decisionId: "a" });
    expect(reachable(changed, 5)).toBe(2);
  });
  it("discards a saved reply whose voice is missing", () => {
    const s = atReveal();
    const bad = { ...s, rounds: { ...s.rounds, 1: { ...s.rounds[1]!, reply: { ...s.rounds[1]!.reply!, toneId: undefined } } } };
    saveState(bad as never);
    expect(loadState()).toBeNull();
    saveState(s);
    expect(loadState()).not.toBeNull();
  });
  it("never shows a screen whose data is missing", () => {
    expect(reachable(createInitialState(EXERCISE), 4)).toBe(0);
    expect(reachable(atReveal(), 8)).toBe(4);
  });
  it("ignores a second request while one is running, and late answers", () => {
    let s = reducer(createInitialState(EXERCISE), { type: "REQUEST", op: "round", requestId: "1", roundNumber: 1 });
    expect(reducer(s, { type: "REQUEST", op: "round", requestId: "2", roundNumber: 1 })).toBe(s);
    s = reducer(s, { type: "RESTART", exerciseId: EXERCISE });
    expect(reducer(s, { type: "ROUND_READY", requestId: "1", result: curatedRound({ roleId: "general", roundNumber: 1 }) })).toBe(s);
  });
  it("keeps every choice after a failure and counts repeats", () => {
    let s = reducer(atReveal(), { type: "GO_TO", position: 2 });
    s = reducer(s, { type: "SET_DECISION", decisionId: "a" });
    for (const id of ["x", "y"]) {
      s = reducer(s, { type: "REQUEST", op: "reply", requestId: id, roundNumber: 1 });
      s = reducer(s, { type: "REQUEST_FAILED", requestId: id, code: "TEMPORARY_UNAVAILABLE", message: "m" });
    }
    expect(s).toMatchObject({ roleId: "finance", position: 2, error: { failures: 2 } });
    expect(s.rounds[1]?.decisionId).toBe("a");
  });
  it("restart clears everything", () => {
    expect(reducer(atReveal(), { type: "RESTART", exerciseId: EXERCISE })).toEqual(createInitialState(EXERCISE));
  });
});

describe("refresh recovery", () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });
  it("restores the same screen from session storage and leaves course progress alone", () => {
    localStorage.setItem("untutorial-progress", "course");
    const s = atReveal();
    saveState(s, NOW);
    expect(loadState(NOW + 1000)).toEqual(s);
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem("untutorial-progress")).toBe("course");
  });
  it.each<[string, (raw: { savedAt: number; state: ExerciseState }) => void]>([
    ["old", (r) => { r.savedAt = NOW - 13 * 3600_000; }],
    ["edited", (r) => { r.state.rounds[1]!.round.scenario.facts[0].text = "changed"; }],
    ["wrong version", (r) => { (r.state as { version: number }).version = 9; }],
  ])("discards %s data", (_name, change) => {
    saveState(atReveal(), NOW);
    const raw = JSON.parse(sessionStorage.getItem(STORAGE_KEY)!);
    change(raw);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(raw));
    expect(loadState(NOW + 1000)).toBeNull();
  });
  it("survives junk and an unavailable store", () => {
    sessionStorage.setItem(STORAGE_KEY, "{");
    expect(loadState()).toBeNull();
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    expect(() => saveState(atReveal())).not.toThrow();
    spy.mockRestore();
  });
});

describe("live service", () => {
  const input = { exerciseId: EXERCISE, roleId: "general", roundNumber: 1, previousRoundToken: null, requestId: "r1" } as const;
  const signal = () => new AbortController().signal;
  const connect = (h: ReturnType<typeof harness>) =>
    createLiveService({
      baseUrl: "https://p.example", publishableKey: "pk",
      fetch: (async (url: string, init: RequestInit) => {
        const { status, text } = await h.send(new URL(url).pathname.replace("/functions/v1/reply-test", ""), null, { raw: init.body as string });
        return new Response(text, { status });
      }) as unknown as typeof fetch,
    });
  it("runs both calls against the real handler", async () => {
    const service = connect(harness({ steps: [modelRound(), modelReply()] }));
    const round = await service.getRound(input, signal());
    expect(round.mode).toBe("live");
    const reply = await service.getReply({ exerciseId: EXERCISE, round, decisionId: "a", toneId: "direct_professional", preferProse: true, requestId: "r2" }, signal());
    expect(reply.mode).toBe("live");
  });
  it("passes on the server's curated label", async () => {
    expect((await connect(harness({ steps: [{}, {}] })).getRound(input, signal())).mode).toBe("curated");
  });
  it.each<[string, () => Promise<Response>, string]>([
    ["no network", async () => { throw new TypeError("offline"); }, "TEMPORARY_UNAVAILABLE"],
    ["429", async () => new Response("", { status: 429 }), "RATE_LIMITED"],
    ["410", async () => new Response("", { status: 410 }), "EXPIRED_ROUND"],
    ["503 HTML", async () => new Response("<html>", { status: 503 }), "TEMPORARY_UNAVAILABLE"],
    ["200 with junk", async () => Response.json({ mode: "live" }), "INTERNAL_ERROR"],
  ])("turns %s into a safe error", async (_name, fetch, code) => {
    const service = createLiveService({ baseUrl: "https://p.example", publishableKey: "pk", fetch: fetch as unknown as typeof globalThis.fetch });
    const error = await service.getRound(input, signal()).catch((e) => e);
    expect(error).toBeInstanceOf(ServiceError);
    expect(error.code).toBe(code);
    expect(error.message).toContain("Your choices are saved");
  });
  it("never sends a browser-built round to the server", async () => {
    const fetch = vi.fn();
    const service = createLiveService({ baseUrl: "https://p.example", publishableKey: "pk", fetch: fetch as unknown as typeof globalThis.fetch });
    const round = curatedRound({ roleId: "general", roundNumber: 1 });
    await service.getReply({ exerciseId: EXERCISE, round, decisionId: "a", toneId: "direct_professional", preferProse: true, requestId: "r" }, signal());
    await service.getRound({ ...input, roundNumber: 2 }, signal());
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("playbook", () => {
  const make = (over: Partial<Parameters<typeof buildPlaybook>[0]> = {}) => {
    const reply = modelReply();
    return buildPlaybook({ toneId: "direct_professional", preferProse: true, decisionId: "a", decisionLabel: "Send a review copy today", scenarioType: "manager_update", reply, ...over });
  };
  it("is complete, readable plain text with all eight habits and the safety rules", () => {
    const { plainText, instruction, sections } = make();
    for (const id of STYLE_TAGS) {
      expect(plainText).toContain(STYLE_PATTERNS[id].label);
      expect(instruction).toContain(STYLE_PATTERNS[id].rule);
    }
    for (const rule of ["Do not invent", "Keep unknowns visible", "ask me one short question and wait", "Do not send anything"]) expect(instruction).toContain(rule);
    for (const s of sections) expect(plainText).toContain(s.body);
    expect(plainText).toContain("My decision: Send a review copy today");
    expect(plainText).not.toMatch(/undefined|null|\[object|<[a-z]/i);
  });
  it("changes with tone, list preference and decision, and is deterministic", () => {
    expect(make().plainText).toBe(make().plainText);
    const variants = [make(), make({ toneId: "warm_conversational" }), make({ toneId: "formal_precise" }), make({ preferProse: false }), make({ decisionId: "unsure" })];
    expect(new Set(variants.map((v) => v.plainText)).size).toBe(5);
    expect(buildInstruction("formal_precise", true)).not.toBe(buildInstruction("direct_professional", true));
  });
  it("carries both lessons after a second round", () => {
    expect(make({ earlierLesson: "First lesson." }).plainText).toMatch(/First lesson\.[\s\S]*Lesson: /);
  });
});

describe("analytics", () => {
  it("sends nothing when off", () => {
    const transport = vi.fn();
    createAnalytics({ enabled: false, transport }).track("test_started", { exerciseId: EXERCISE });
    expect(transport).not.toHaveBeenCalled();
  });
  it("lets only allowlisted values through and drops repeated views", () => {
    const transport = vi.fn();
    const a = createAnalytics({ enabled: true, transport });
    const input = { exerciseId: EXERCISE, roleId: "general", reply: "private text", decisionId: "typed by hand" } as never;
    a.track("result_viewed", input);
    a.track("result_viewed", input);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport).toHaveBeenCalledWith("result_viewed", { schemaVersion: 1, exerciseId: EXERCISE, roleId: "general" });
    expect(sanitize({ exerciseId: "someone@example.com" })).toBeNull();
  });
  it("never throws, and reduces campaign links to a label", () => {
    expect(() => createAnalytics({ enabled: true, transport: () => { throw new Error("x"); } }).track("restart", { exerciseId: EXERCISE })).not.toThrow();
    expect(["?utm_source=Instagram", "?source=evil<script>", ""].map(sourceFrom)).toEqual(["instagram", "other", "direct"]);
    expect([1e3, 60e3, 100e3, 300e3, 301e3].map(durationBucket)).toEqual(["<30s", "30-90s", "90-180s", "180-300s", ">300s"]);
  });
});

describe("static page", () => {
  it("rewrites only the metadata of the site shell", () => {
    const shell = readFileSync("index.html", "utf8");
    const html = renderReplyTestHtml(shell);
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).toContain('rel="canonical" href="https://untutorial.in/reply-test"');
    expect(html).toMatch(/og:title" content="The Reply Test/);
    expect(html.split("<body>")[1]).toBe(shell.split("<body>")[1]);
    expect(() => renderReplyTestHtml("<html></html>")).toThrow();
  });
});
