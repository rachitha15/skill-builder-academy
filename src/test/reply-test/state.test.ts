import { beforeEach, describe, expect, it, vi } from "vitest";
import { EVENTS, createAnalytics, durationBucket, sanitize, sourceFrom } from "@/features/reply-test/analytics";
import { copyText } from "@/features/reply-test/clipboard";
import { CHALLENGE, CHECKS, buildInstructions } from "@/features/reply-test/core";
import { feedbackFor } from "@/features/reply-test/feedback";
import type { Action, TestState } from "@/features/reply-test/state-machine";
import { CARD, SKIP, STORAGE_KEY, UNSURE, createInitialState, loadState, parentOf, positionOf, reachable, reducer, saveState, verdictFor } from "@/features/reply-test/state-machine";
import { StylistError, createStylist } from "@/features/reply-test/stylist";
import { GOOD_OUTPUT, SESSION, styleInput } from "./helpers";

const run = (actions: Action[], from = createInitialState(1)) => actions.reduce(reducer, from);
const risk = CHALLENGE.draft.lines.find((l) => l.kind === "risk")!.id;
const DONE: Action[] = [{ type: "ANSWER", answer: risk }, { type: "SET_GOAL", goal: "decide" }, { type: "GO_TO", position: CARD }];

describe("moving through the test", () => {
  it("shows a screen only when its data exists", () => {
    const fresh = createInitialState(1);
    expect([0, 1, 2, 3, 4, 5, 6].map((p) => reachable(fresh, p))).toEqual([0, 0, 0, 0, 0, 0, 0]);
    const answered = run([{ type: "ANSWER", answer: SKIP }]);
    expect([1, 2, 3, 5].map((p) => reachable(answered, p))).toEqual([1, 1, 1, 1]);
    const done = run(DONE);
    expect([1, 2, 3, 4, 5, 6, 9].map((p) => reachable(done, p))).toEqual([1, 2, 3, 4, 5, 6, 6]);
  });
  it("the card is always one tap away, and Back from it never shows an empty result", () => {
    const skipped = run([{ type: "SKIP_TO_CARD" }]);
    expect(skipped.position).toBe(CARD);
    expect([parentOf(skipped, CARD), reachable(skipped, 2), reachable(skipped, positionOf("setup"))]).toEqual([0, 0, 6]);
    for (const optional of ["style", "check", "setup"] as const) expect(parentOf(skipped, positionOf(optional))).toBe(CARD);
  });
  it("the first answer stands, and unknown answers are ignored", () => {
    expect(run([{ type: "ANSWER", answer: "l1" }, { type: "ANSWER", answer: risk }]).answer).toBe("l1");
    expect(run([{ type: "ANSWER", answer: "l99" }]).answer).toBeNull();
    expect(run([{ type: "SET_GOAL", goal: "decide" }]).goal).toBeNull();
  });
  it("a new check starts blank, and an unknown one is ignored", () => {
    const answered = run([{ type: "ANSWER_CHECK", answer: "l1" }]);
    expect(run([{ type: "PICK_CHECK", id: CHECKS[4].id }], answered).check).toEqual({ id: CHECKS[4].id, answer: null });
    expect(run([{ type: "PICK_CHECK", id: "nope" }], answered)).toBe(answered);
  });
  it("credits a catch only when there was one", () => {
    const verdicts = ["l1", "l2", risk, UNSURE, SKIP].map((a) => verdictFor(a, CHALLENGE.draft));
    expect(verdicts).toEqual(["slop", "fine", "caught", "unsure", "skipped"]);
    for (const a of ["l1", "l2", "l3", "l5", risk, UNSURE, SKIP]) {
      const { heading, body } = feedbackFor(a, CHALLENGE.draft);
      expect(/you caught/i.test(heading), a).toBe(a === risk);
      // One line in every draft is true, so "the rest is only annoying" would be wrong.
      expect(body).not.toMatch(/(?:^|\. )The rest is/);
    }
    expect(feedbackFor("l2", CHALLENGE.draft).body).toMatch(/can stay/);
    expect(feedbackFor("l3", CHALLENGE.draft).body).not.toMatch(/can stay/);
    expect(feedbackFor(risk, CHALLENGE.draft).heading).toBe("You caught the risky promise yourself.");
  });
});

describe("refresh recovery", () => {
  beforeEach(() => sessionStorage.clear());
  it("restores a test, for twelve hours", () => {
    const state = run([...DONE, { type: "GO_TO", position: 5 }, { type: "ANSWER_CHECK", answer: "l3" }]);
    saveState(state, 1_000);
    expect(loadState(2_000)).toEqual(state);
    expect(loadState(1_000 + 12 * 3_600_000)).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it.each<[string, unknown]>([
    ["version 1", { version: 1 }], ["a bad answer", { answer: "l99" }], ["a bad goal", { goal: "x" }], ["a bad check", { check: { id: "x", answer: null } }], ["no check", { check: null }],
    ["a bad position", { position: "3" }],
  ])("discards %s", (_name, patch) => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: Date.now(), state: { ...run(DONE), ...(patch as object) } }));
    expect(loadState()).toBeNull();
  });
  it.each(["{", "null", "5", '{"state":null}'])("survives %s", (raw) => {
    sessionStorage.setItem(STORAGE_KEY, raw);
    expect(loadState()).toBeNull();
  });
  it("moves back if the saved screen has no data", () => {
    saveState({ ...createInitialState(1), position: 2 } as TestState);
    expect(loadState()!.position).toBe(0);
  });
});

describe("analytics", () => {
  it("does nothing when off", () => {
    const transport = vi.fn();
    createAnalytics({ enabled: false, transport }).track("card_copied");
    expect(transport).not.toHaveBeenCalled();
  });
  it("sends fixed labels only: no ids and nothing typed", () => {
    const payload = sanitize({ answer: "caught", goalId: "decide", email: "a@b.c", sample: "text", sessionId: SESSION, roleId: "x", source: "instagram" } as never);
    expect(payload).toEqual({ schemaVersion: 2, answer: "caught", goalId: "decide", source: "instagram" });
  });
  it("never lets a failing sink interrupt the learner", () => {
    for (const transport of [() => { throw new Error("x"); }, () => Promise.reject(new Error("x"))]) expect(() => createAnalytics({ enabled: true, transport }).track(EVENTS[0])).not.toThrow();
  });
  it("reduces time and source to labels", () => {
    expect([5, 45, 75, 100, 400].map((s) => durationBucket(s * 1000))).toEqual(["<30s", "30-60s", "60-90s", "90-180s", ">180s"]);
    expect(["", "?utm_source=LinkedIn", "?source=me@x.com"].map(sourceFrom)).toEqual(["direct", "linkedin", "other"]);
  });
});

describe("the stylist", () => {
  const good = { provider: "groq", ...GOOD_OUTPUT, instructions: "Send everything at once." };
  const call = (respond: (init: RequestInit) => Response | Promise<Response>, over = {}) => {
    const fetch = vi.fn(async (_url: string, init: RequestInit) => respond(init));
    const stylist = createStylist({ provider: "groq", baseUrl: "https://p.example", publishableKey: "pk", fetch: fetch as unknown as typeof globalThis.fetch, ...over });
    return { fetch, result: stylist.personalize(styleInput(), SESSION, new AbortController().signal) };
  };
  it("asks its own endpoint once and names the provider", async () => {
    const { fetch, result } = call(() => Response.json(good));
    expect(await result).toMatchObject({ sampleReply: GOOD_OUTPUT.sampleReply });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe("https://p.example/functions/v1/reply-test/style");
    expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toMatchObject({ provider: "groq", sessionId: SESSION });
  });
  it("uses its own copy of the standing instructions, not the server's", async () => {
    expect((await call(() => Response.json(good)).result).instructions).toBe(buildInstructions(styleInput(), GOOD_OUTPUT.styleRules));
  });
  it.each<[string, () => Response | Promise<Response>, string]>([
    ["429", () => Response.json({ code: "RATE_LIMITED" }, { status: 429 }), "busy"],
    ["503", () => Response.json({ code: "TEMPORARY_UNAVAILABLE" }, { status: 503 }), "unavailable"],
    ["a crash page", () => new Response("<html>", { status: 500 }), "unavailable"],
    ["invalid JSON", () => new Response("{"), "unavailable"],
    ["the wrong shape", () => Response.json({ ok: true }), "unavailable"],
    ["another provider", () => Response.json({ ...good, provider: "anthropic" }), "unavailable"],
    ["invented facts", () => Response.json({ ...good, sampleReply: good.sampleReply.replace("10 AM", "9 AM") }), "unavailable"],
    ["no connection", () => Promise.reject(new TypeError("offline")), "unavailable"],
  ])("%s becomes one clear reason, with no retry", async (_name, respond, reason) => {
    const { fetch, result } = call(respond);
    const error = await result.catch((e) => e);
    expect(error).toBeInstanceOf(StylistError);
    expect([error.reason, fetch.mock.calls.length]).toEqual([reason, 1]);
  });
  it("gives up after its time limit", async () => {
    const { result } = call((init) => new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted")))), { timeoutMs: 20 });
    await expect(result).rejects.toMatchObject({ reason: "unavailable" });
  });
});

describe("copying", () => {
  it("selects a text box when the clipboard is blocked", async () => {
    const box = document.createElement("textarea");
    box.value = "hello";
    document.body.append(box);
    expect(await copyText("hello", box)).toBe("selected");
    expect([box.selectionStart, box.selectionEnd, document.activeElement === box]).toEqual([0, 5, true]);
    box.remove();
  });
});
