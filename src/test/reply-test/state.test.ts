import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EVENTS, choiceLabel, createAnalytics, durationBucket, sanitize, sourceFrom, stepPath, vercelTransport } from "@/features/reply-test/analytics";
import { copyText } from "@/features/reply-test/clipboard";
import { LiveError, createLiveDrafts } from "@/features/reply-test/live-drafts";
import type { Action, TestState } from "@/features/reply-test/state-machine";
import { CARD, STORAGE_KEY, cardPreferences, comparedPreferences, createInitialState, loadState, reachable, reducer, saveState } from "@/features/reply-test/state-machine";
import { SESSION, WITH, WITHOUT } from "./helpers";

const run = (actions: Action[], from = createInitialState(1)) => actions.reduce(reducer, from);
const pick = (preference: "status" | "short" | "plain" | "formal"): Action => ({ type: "TOGGLE", preference });
const AS_IS: Action = { type: "TOGGLE_AS_IS" };
const DONE: Action[] = [pick("short"), pick("status"), { type: "VOTE", vote: "with" }, { type: "GO_TO", position: CARD }];

describe("moving through the exercise", () => {
  it("shows the later screens only once there is feedback", () => {
    expect([-1, 0, 1, 2, 3].map((p) => reachable(createInitialState(1), p))).toEqual([0, 0, 1, 1, 1]);
    for (const given of [[AS_IS], [pick("plain")]]) expect([0, 1, 2, 3, 9].map((p) => reachable(run(given), p))).toEqual([0, 1, 2, 3, 3]);
  });
  it("keeps up to two preferences, in one order however they were tapped", () => {
    expect(run([pick("formal"), pick("status")]).preferences).toEqual(["status", "formal"]);
    const full = run([pick("formal"), pick("status")]);
    expect(reducer(full, pick("short"))).toBe(full);
    expect(run([pick("status"), pick("short")], full).preferences).toEqual(["short", "formal"]);
  });
  it("happy with this version and a preference never go together", () => {
    expect(run([pick("short"), AS_IS])).toMatchObject({ preferences: [], asIs: true });
    expect(run([AS_IS, pick("short")])).toMatchObject({ preferences: ["short"], asIs: false });
    expect(run([AS_IS, AS_IS]).asIs).toBe(false);
  });
  it("changing the feedback clears the vote it was about", () => {
    expect(run([pick("plain")], run(DONE)).vote).toBe("with");
    expect(run([pick("short")], run(DONE)).vote).toBeNull();
    expect(run([AS_IS], run(DONE)).vote).toBeNull();
    expect(run([{ type: "VOTE", vote: "with" }]).vote).toBeNull();
  });
  it("applies the same preferences to the second email and to the card", () => {
    const s = run(DONE);
    expect([comparedPreferences(s), cardPreferences(s)]).toEqual([["status", "short"], ["status", "short"]]);
  });
  it("adds an instruction for someone who kept the draft only if they preferred the example", () => {
    const kept = run([AS_IS]);
    expect([comparedPreferences(kept), cardPreferences(kept)]).toEqual([["status"], []]);
    expect(cardPreferences(run([{ type: "VOTE", vote: "without" }], kept))).toEqual([]);
    expect(cardPreferences(run([{ type: "VOTE", vote: "with" }], kept))).toEqual(["status"]);
  });
});

describe("refresh recovery", () => {
  beforeEach(() => sessionStorage.clear());
  it("restores the exercise, for twelve hours", () => {
    const state = run(DONE);
    saveState(state, 1_000);
    expect(loadState(2_000)).toEqual(state);
    expect(loadState(1_000 + 12 * 3_600_000)).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it.each<[string, unknown]>([
    ["version 2", { version: 2 }], ["an unknown preference", { preferences: ["rude"] }], ["a repeated one", { preferences: ["short", "short"] }], ["three", { preferences: ["status", "short", "plain"] }],
    ["both kinds of answer", { asIs: true }], ["no preferences", { preferences: null }], ["a bad vote", { vote: "x" }], ["a bad position", { position: "3" }],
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
    expect(loadState()!.position).toBe(1);
  });
});

describe("analytics", () => {
  it("does nothing when off", () => {
    const transport = vi.fn();
    createAnalytics({ enabled: false, transport }).track("instructions_copied");
    expect(transport).not.toHaveBeenCalled();
  });
  it("sends fixed labels only: no ids and nothing typed", () => {
    const payload = sanitize({ feedback: "as_is", choices: "status+short", vote: "with", email: "a@b.c", sample: "text", sessionId: SESSION, rating: "great!!", source: "instagram" } as never);
    expect(payload).toEqual({ schemaVersion: 3, feedback: "as_is", choices: "status+short", vote: "with", source: "instagram" });
    expect(sanitize({ choices: "Hi Maya" })).toEqual({ schemaVersion: 3 });
    expect([choiceLabel(run([AS_IS])), choiceLabel(run(DONE))]).toEqual(["as_is", "status+short"]);
  });
  it("never lets a failing sink interrupt the learner", () => {
    for (const transport of [() => { throw new Error("x"); }, () => Promise.reject(new Error("x"))]) expect(() => createAnalytics({ enabled: true, transport }).track(EVENTS[0])).not.toThrow();
  });
  it("reduces time and source to labels", () => {
    expect([5, 45, 75, 100, 400].map((s) => durationBucket(s * 1000))).toEqual(["under-30s", "30-60s", "60-90s", "90-180s", "over-180s"]);
    expect(["", "?utm_source=LinkedIn", "?source=youtube", "?source=me@x.com"].map(sourceFrom)).toEqual(["direct", "linkedin", "youtube", "other"]);
  });
});

describe("sending steps to Vercel", () => {
  /** What Vercel's script does with these calls: beforeSend is replaced, then applied to each view as it is sent. */
  const script = () => {
    const sent: string[] = [];
    let before = (view: { url: string }) => view;
    const va = (name: string, value: never) => {
      if (name === "beforeSend") before = value;
      if (name === "pageview") sent.push(before({ url: window.location.href }).url);
    };
    return { sent, va };
  };
  afterEach(() => { window.va = undefined; });

  it("names the step, and leaves the next ordinary page view alone", () => {
    const { sent, va } = script();
    window.va = va as never;
    const real = createAnalytics({ enabled: true, transport: vercelTransport });
    real.track("start", { source: "linkedin" });
    real.track("preference_vote", { vote: "with", choices: "status+short" });
    window.va!("pageview", {});
    expect(sent.map((url) => new URL(url).pathname)).toEqual(["/reply-test/start/linkedin", "/reply-test/vote/with", window.location.pathname]);
  });
  it("still names it right when the script arrives later and replays the calls", () => {
    const queue: [string, never][] = [];
    window.va = ((...call: [string, never]) => { queue.push(call); }) as never;
    void vercelTransport("instructions_copied", {});
    const { sent, va } = script();
    queue.forEach((call) => va(...call));
    va("pageview", undefined as never);
    expect(sent.map((url) => new URL(url).pathname)).toEqual(["/reply-test/copied", window.location.pathname]);
  });
  it("does nothing when the script is blocked", () => {
    window.va = undefined;
    expect(() => vercelTransport("start", {})).not.toThrow();
  });
  it("makes plain addresses, for every event", () => {
    const paths = EVENTS.map((e) => stepPath(e, sanitize({ feedback: "short", vote: "without", rating: "somewhat", source: "direct", durationBucket: durationBucket(5) })));
    expect(new Set(paths).size).toBe(EVENTS.length);
    for (const path of paths) expect(path).toMatch(/^\/reply-test\/[a-z-]+(?:\/[a-z0-9_-]+)?$/);
  });
});

describe("live drafts", () => {
  const good = { provider: "groq", without: WITHOUT, with: WITH };
  const call = (respond: (init: RequestInit) => Response | Promise<Response>, over = {}) => {
    const fetch = vi.fn(async (_url: string, init: RequestInit) => respond(init));
    const live = createLiveDrafts({ provider: "groq", baseUrl: "https://p.example", publishableKey: "pk", fetch: fetch as unknown as typeof globalThis.fetch, ...over });
    return { fetch, result: live.write(["status", "plain"], SESSION, new AbortController().signal) };
  };
  it("asks its own endpoint once, and sends only the choices", async () => {
    const { fetch, result } = call(() => Response.json(good));
    expect(await result).toEqual({ without: WITHOUT, with: WITH });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe("https://p.example/functions/v1/reply-test/drafts");
    expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toEqual({ provider: "groq", sessionId: SESSION, preferences: ["status", "plain"] });
  });
  it.each<[string, () => Response | Promise<Response>, string]>([
    ["429", () => Response.json({ code: "RATE_LIMITED" }, { status: 429 }), "busy"],
    ["503", () => Response.json({ code: "TEMPORARY_UNAVAILABLE" }, { status: 503 }), "unavailable"],
    ["a crash page", () => new Response("<html>", { status: 500 }), "unavailable"],
    ["invalid JSON", () => new Response("{"), "unavailable"],
    ["the wrong shape", () => Response.json({ ok: true }), "unavailable"],
    ["another provider", () => Response.json({ ...good, provider: "anthropic" }), "unavailable"],
    ["invented facts", () => Response.json({ ...good, with: WITH.replace("3 PM", "5 PM") }), "unavailable"],
    ["no connection", () => Promise.reject(new TypeError("offline")), "unavailable"],
  ])("%s becomes one clear reason, with no retry", async (_name, respond, reason) => {
    const { fetch, result } = call(respond);
    const error = await result.catch((e) => e);
    expect(error).toBeInstanceOf(LiveError);
    expect([error.reason, fetch.mock.calls.length]).toEqual([reason, 1]);
  });
  it("gives up after its time limit", async () => {
    const { result } = call((init) => new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted")))), { timeoutMs: 20 });
    await expect(result).rejects.toMatchObject({ reason: "unavailable" });
  });
});

describe("copying", () => {
  it("selects the whole card when the clipboard is blocked", async () => {
    const card = document.createElement("div");
    card.innerHTML = "<p>one</p><p>two</p>";
    document.body.append(card);
    expect(await copyText("one\ntwo", card)).toBe("selected");
    const range = window.getSelection()!.getRangeAt(0);
    expect([range.startContainer, range.startOffset, range.endContainer, range.endOffset]).toEqual([card, 0, card, 2]);
    card.remove();
  });
});
