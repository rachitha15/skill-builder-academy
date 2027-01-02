import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTracker, durationOf, eventPath } from "@/features/briefing-test/analytics";
import type { Claim, OtherAsk, OtherId, Ref } from "@/features/briefing-test/sources";
import {
  AFTER, BEFORE, CAPACITY, FIRST_BRIEFING, GROUPS, LAST_WEEK, MESSAGE, NEEDED, OTHER_ASKS, OTHER_IDS, REASON_TEXT, REVIEW, SECOND_BRIEFING, TRACKER, otherAnswer, refLabel,
} from "@/features/briefing-test/sources";
import type { Action, State } from "@/features/briefing-test/state";
import { LAST, STORAGE_KEY, createState, loadState, reachable, reducer, saveState } from "@/features/briefing-test/state";
import { briefingTestIncluded, renderBriefingTestHtml } from "@/features/briefing-test/static-page";
import { FIELD_MAX, PRESETS, STARTER_FILES, STARTER_PASTE, STARTER_PROMPT, TASKS, fileHref, workflowText } from "@/features/briefing-test/workflow";

const lines = (ref: Ref) => ref.source.lines.filter((l) => ref.lines.includes(l.id)).map((l) => l.cells.join(" "));
const evidence = (c: Claim) => c.refs.flatMap(lines).join(" | ");
const claim = (b: typeof FIRST_BRIEFING, id: string) => b.claims.find((c) => c.id === id)!;
const run = (...actions: Action[]) => actions.reduce(reducer, createState(0));
const ANSWERED: Action[] = [{ type: "GIVE", source: "review" }, { type: "GIVE", source: "tracker" }, { type: "ASK", ask: "full" }, { type: "ANSWERED" }];
const UPDATED: Action[] = [...ANSWERED, { type: "ADD_MESSAGE" }, { type: "RERAN" }];

describe("the figures", () => {
  it("match the brief, before and after the message", () => {
    expect([CAPACITY, NEEDED, LAST_WEEK]).toEqual([50, 45, 34]);
    expect(GROUPS.map((g) => [g.confirmed, g.held])).toEqual([[22, 0], [16, 0], [0, 8]]);
    expect(BEFORE).toEqual({ confirmed: 38, held: 8, left: 12, ready: false });
    expect(AFTER).toEqual({ confirmed: 46, held: 0, left: 4, ready: true });
    expect(BEFORE.confirmed + BEFORE.held).toBe(AFTER.confirmed + AFTER.held); // Nobody was added.
  });

  it("are the ones in the documents", () => {
    expect(REVIEW.lines.map((l) => l.cells[0])).toEqual([
      "Room capacity: 50.", "Send the host briefing once at least 45 people have confirmed.", "A hold is not a confirmation.", "Last week: 34 confirmed.",
    ]);
    expect(TRACKER.lines.map((l) => l.cells)).toEqual([["Group A", "22", "0"], ["Group B", "16", "0"], ["Group C", "0", "8"]]);
    expect(MESSAGE.lines[0].cells[0]).toBe("All 8 people in Group C have accepted.");
  });

  it("are stated in each briefing, and every claim points at lines that support it", () => {
    expect(claim(FIRST_BRIEFING, "confirmed").text).toMatch(/^38 .*up 4 /);
    expect(evidence(claim(FIRST_BRIEFING, "confirmed"))).toBe("Group A 22 0 | Group B 16 0 | Last week: 34 confirmed.");
    expect(evidence(claim(FIRST_BRIEFING, "held"))).toBe("Group C 0 8 | A hold is not a confirmation.");
    expect(evidence(claim(FIRST_BRIEFING, "verdict"))).toMatch(/at least 45/);
    expect(claim(SECOND_BRIEFING, "confirmed").text).toBe("46 people have confirmed, up from 38.");
    expect(evidence(claim(SECOND_BRIEFING, "confirmed"))).toMatch(/All 8 people in Group C .*Move them to confirmed.*Group A 22 0.*Group B 16 0.*Group C 0 8/);
    expect(claim(SECOND_BRIEFING, "left").text).toBe("4 places remain.");
    expect(evidence(claim(SECOND_BRIEFING, "left"))).toMatch(/capacity: 50/);
    expect(REASON_TEXT["new-people"].reply).toContain("54 names");
  });

  it("never refer to a line that isn't there", () => {
    const other = OTHER_ASKS.flatMap((ask) => subsets(OTHER_IDS).flatMap((given) => otherAnswer(given, ask).claims));
    const all = [FIRST_BRIEFING, SECOND_BRIEFING].flatMap((b) => [...b.claims, b.check]).concat(other).flatMap((c) => c.refs).concat(Object.values(REASON_TEXT).flatMap((r) => r.refs));
    for (const ref of all) {
      expect(ref.lines.length).toBeGreaterThan(0);
      expect(lines(ref), refLabel(ref)).toHaveLength(ref.lines.length);
    }
  });
});

function subsets<T>(all: readonly T[]): T[][] {
  return all.reduce<T[][]>((sets, item) => [...sets, ...sets.map((s) => [...s, item])], [[]]);
}

describe("the second job", () => {
  it("is solved only by the rule, the rota, the swap and a question that asks for the decision", () => {
    for (const given of subsets(OTHER_IDS)) for (const ask of OTHER_ASKS) {
      const all = ask === "cover" && (["rules", "rota", "swap"] as OtherId[]).every((id) => given.includes(id));
      expect(otherAnswer(given, ask).outcome === "solved", `${given} ${ask}`).toBe(all);
    }
  });

  it("uses only what Pip was given, and never gives the answer away", () => {
    for (const given of subsets(OTHER_IDS)) for (const ask of OTHER_ASKS) {
      const { claims, feedback, outcome } = otherAnswer(given, ask);
      for (const ref of claims.flatMap((c) => c.refs)) expect(given).toContain(ref.source.id);
      if (!given.includes("rota")) expect(claims[0].text).not.toMatch(/Asha|Bilal|Chen|Dev/);
      if (outcome !== "solved") expect(claims.map((c) => c.text).join() + feedback).not.toMatch(/isn’t covered|neither can approve/);
    }
  });

  it("says a phone list wasn't needed", () => {
    expect(otherAnswer(["rules", "rota", "swap", "phones"], "cover").feedback).toMatch(/leave personal details/);
    expect(otherAnswer(["rules", "rota", "swap"], "cover" as OtherAsk).feedback).not.toMatch(/phone/);
  });
});

describe("moving through it", () => {
  it("opens each screen only once its data exists", () => {
    expect(reachable(createState(0), LAST)).toBe(1);
    expect(reachable(run(...ANSWERED), LAST)).toBe(3);
    expect(reachable(run(...UPDATED), LAST)).toBe(4);
    const reasoned = run(...UPDATED, { type: "REASON", reason: "new-people" });
    expect(reachable(reasoned, LAST)).toBe(5);
    expect(reachable(run(...UPDATED, { type: "REASON", reason: "moved" }, { type: "OTHER_GIVE", source: "rota" }, { type: "OTHER_ASK", ask: "cover" }, { type: "OTHER_RAN" }), LAST)).toBe(LAST);
  });

  it("gives a thin request a thin answer, and stays there", () => {
    const s = run(...ANSWERED.slice(0, 2), { type: "ASK", ask: "summary" }, { type: "ANSWERED" });
    expect([s.answered, s.briefed, s.position]).toEqual(["summary", false, 0]);
  });

  it("ignores steps taken out of order, and drops what followed a changed request", () => {
    expect(run({ type: "ANSWERED" }, { type: "ADD_MESSAGE" }, { type: "RERAN" }, { type: "REASON", reason: "moved" }, { type: "OTHER_RAN" }, { type: "OTHER_CHECK", check: "swap" })).toEqual(createState(0));
    const s = run(...UPDATED, { type: "ASK", ask: "yes-no" });
    expect([s.briefed, s.updated, s.messageAdded]).toEqual([false, false, false]);
  });

  describe("after a refresh", () => {
    beforeEach(() => sessionStorage.clear());
    const stored = (change: (s: State) => unknown, savedAt = 1_000) => {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt, state: change(run(...UPDATED, { type: "TASK", task: "weekly" }, { type: "EDIT", field: "goal", value: "Mine" })) }));
      return loadState(2_000);
    };
    it("comes back as it was", () => {
      const s = run(...UPDATED, { type: "REASON", reason: "moved" }, { type: "TASK", task: "other" }, { type: "EDIT", field: "goal", value: "Mine" });
      saveState(s, 1_000);
      expect(loadState(2_000)).toEqual(s);
      expect(loadState(1_000 + 13 * 3_600_000)).toBeNull();
    });
    it("starts again rather than trust anything damaged", () => {
      expect(stored((s) => s)).not.toBeNull();
      for (const change of [
        (s: State) => ({ ...s, version: 2 }), (s: State) => ({ ...s, ask: "x" }), (s: State) => ({ ...s, given: ["review", "review"] }), (s: State) => ({ ...s, other: null }),
        (s: State) => ({ ...s, task: "x" }), (s: State) => ({ ...s, edits: { weekly: { goal: 5 } } }), (s: State) => ({ ...s, edits: { x: {} } }),
      ]) expect(stored(change)).toBeNull();
      expect(stored((s) => ({ ...s, position: 99 }))?.position).toBe(4);
    });
  });
});

describe("the workflow card", () => {
  it("is different for every task, and always has the parts that make it work", () => {
    const cards = TASKS.map((t) => workflowText(t, PRESETS[t].fields));
    expect(new Set(cards).size).toBe(TASKS.length);
    for (const card of cards) for (const part of ["WHAT I NEED TO DECIDE", "MY SOURCES", "MY RULE", /What changed/, /recommend/, /Evidence beside each important claim/, /Uncertainties/, "WHAT I’LL CHECK MYSELF", "WHEN THERE’S AN UPDATE"]) expect(card).toMatch(part);
    // Every named task comes ready to use: two or three sources, and nothing left to fill in.
    for (const t of TASKS.filter((t) => t !== "other")) {
      expect(workflowText(t, PRESETS[t].fields)).not.toMatch(/\[/);
      for (const value of Object.values(PRESETS[t].fields)) expect(value.length).toBeLessThanOrEqual(FIELD_MAX);
    }
    expect(workflowText("other", PRESETS.other.fields)).toMatch(/\[what I need to decide\]/);
  });

  it("uses what the learner typed, on one line, and leaves out an empty third source", () => {
    const s = run({ type: "TASK", task: "weekly" }, { type: "EDIT", field: "goal", value: "  Do we\nship? " }, { type: "EDIT", field: "source3", value: " " });
    const card = workflowText("weekly", s.edits.weekly!);
    expect(card).toMatch(/DECIDE\nDo we ship\?\n/);
    expect(card).toMatch(/\n2\. [^\n]+\n\nMY RULE/);
    expect(s.edits.meeting).toBeUndefined();
  });

  it("starter files and prompt carry the same made-up figures, without giving the answer", () => {
    expect(STARTER_FILES.map((f) => f.name)).toEqual(["last-review.txt", "rsvp-tracker.csv", "late-update.txt"]);
    expect(STARTER_FILES[1].content).toBe("Group,Confirmed,Held\nGroup A,22,0\nGroup B,16,0\nGroup C,0,8\n");
    for (const f of STARTER_FILES) expect(decodeURIComponent(fileHref(f).split("utf-8,")[1])).toBe(f.content);
    for (const t of [STARTER_PROMPT, STARTER_PASTE]) expect(t).not.toMatch(/\b(38|46)\b/);
  });
});

describe("usage events", () => {
  it("can only ever send fixed labels", () => {
    expect(eventPath("copied", "weekly")).toBe("/briefing-test/copied/weekly");
    expect(eventPath("copied", "my secret project")).toBeNull();
    expect(eventPath("decision")).toBeNull();
    expect(eventPath("feedback", "typed text")).toBe("/briefing-test/feedback");
    expect([1, 2.5, 3.5, 5, 9].map((m) => durationOf(m * 60_000))).toEqual(["under-2m", "2-3m", "3-4m", "4-6m", "over-6m"]);
  });
  it("count once per run, stay off when switched off, and never interrupt", () => {
    const send = vi.fn();
    const on = createTracker(true, send);
    on.track(1, "briefing-seen"); on.track(1, "briefing-seen"); on.track(2, "briefing-seen");
    expect(send).toHaveBeenCalledTimes(2);
    createTracker(false, send).track(1, "feedback");
    expect(send).toHaveBeenCalledTimes(2);
    expect(() => createTracker(true, () => { throw new Error("no"); }).track(1, "feedback")).not.toThrow();
  });
});

describe("private preview", () => {
  it("is built everywhere except the live site, and always asks not to be indexed", () => {
    expect([{ VERCEL_ENV: "production" }, { VERCEL_ENV: "preview" }, {}].map(briefingTestIncluded)).toEqual([false, true, true]);
    const html = renderBriefingTestHtml(readFileSync("index.html", "utf8"));
    expect(html).toMatch(/<meta name="robots" content="noindex, nofollow" \/>/);
    expect(html).toMatch(/<title>The Briefing Test \(private preview\)/);
  });
});
