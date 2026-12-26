import { describe, expect, it } from "vitest";
import { CHALLENGE, CHECKS, DEFAULT_CHECK_ID, GOALS, GOAL_IDS, ORIGINAL_RESPONSE, PROMPT_CARD, ROLE_IDS, STARTING_BRIEF, STYLE_PATTERNS, STYLE_TAGS, WORKFLOW_PROMPT, hasPattern } from "@/features/reply-test/core";
import type { Situation, StyleTag } from "@/features/reply-test/core";

const ALL: Situation[] = [CHALLENGE, ...CHECKS];
const patternsOf = (s: Situation) => [...(s.draft.aside?.patterns ?? []), ...s.draft.lines.flatMap((l) => l.patterns)];
/** Times, dates, amounts and names of days: the things a rewrite could invent. */
const specifics = (text: string) =>
  (text.replace(/\btwo things\b/gi, "").match(/\b\d+(?::\d+)?\s*(?:AM|PM)?\b|\b(?:monday|tuesday|wednesday|thursday|friday|tomorrow|today|this week|yesterday|tonight)\b|\b(?:two|three|four|five|hour)\b/gi) ?? []).map((s) => s.toLowerCase());

describe("every situation", () => {
  it.each(ALL.map((s) => [s.id, s] as const))("%s: one consequential line, real style habits, complete notes", (_id, s) => {
    const risks = s.draft.lines.filter((l) => l.kind === "risk");
    expect(risks).toHaveLength(1);
    // The real failure must stand on its own, not lean on a cliché; one seamless "integrates seamlessly" is allowed.
    expect(risks[0].patterns.length).toBeLessThanOrEqual(1);
    expect(risks[0].note).toBeUndefined();
    expect(s.draft.lines.filter((l) => l.kind === "fine").length).toBeGreaterThan(0);
    for (const line of s.draft.lines) {
      if (line.kind !== "risk") expect(line.note, line.text).toBeTruthy();
      for (const tag of line.patterns.filter((t) => t !== "forced_structure" || !line.label)) expect(hasPattern(tag, line.text), `${tag}: ${line.text}`).toBe(true);
      if (line.kind === "slop") expect(line.patterns.length).toBeGreaterThan(0);
    }
    for (const tag of s.draft.aside?.patterns ?? []) expect(hasPattern(tag, s.draft.aside!.text)).toBe(true);
    const distinct = new Set(patternsOf(s)).size;
    expect(distinct).toBeGreaterThanOrEqual(2);
    expect(distinct).toBeLessThanOrEqual(5);
    expect(new Set(s.draft.lines.map((l) => l.id)).size).toBe(s.draft.lines.length);
    expect(s.facts.some((f) => f.kind === "unknown")).toBe(true);
  });

  it("the risky line isn't always in the same place", () => {
    const places = CHECKS.map((c) => c.draft.lines.findIndex((l) => l.kind === "risk"));
    for (const place of [0, 1, 2, 3]) expect(places.filter((p) => p === place).length, `line ${place + 1}`).toBeLessThanOrEqual(5);
    expect(new Set(places).size).toBe(4);
    expect(places[0]).not.toBe(CHALLENGE.draft.lines.findIndex((l) => l.kind === "risk"));
  });
  it("shows a real run of em dashes somewhere", () => {
    expect(CHECKS.some((c) => c.draft.lines.some((l) => (l.text.match(/—/g) ?? []).length >= 3))).toBe(true);
  });
  it("covers all eight habits, and every role", () => {
    expect(new Set(ALL.flatMap(patternsOf))).toEqual(new Set<StyleTag>(STYLE_TAGS));
    expect(new Set(CHECKS.map((c) => c.roleId))).toEqual(new Set(ROLE_IDS));
    expect(Object.keys(STYLE_PATTERNS)).toHaveLength(8);
    // Most checks should use three or four habits.
    expect(ALL.filter((s) => new Set(patternsOf(s)).size >= 3).length).toBeGreaterThan(ALL.length / 2);
  });

  it("the main challenge and the default check cover all eight between them", () => {
    const check = CHECKS.find((c) => c.id === DEFAULT_CHECK_ID)!;
    expect(check.roleId).not.toBe(CHALLENGE.roleId);
    const seen = new Set([...patternsOf(CHALLENGE), ...patternsOf(check)]);
    expect([...STYLE_TAGS].filter((t) => !seen.has(t))).toEqual(["inflated_vocabulary"]);
  });

  it.each(CHECKS.map((c) => [c.id, c] as const))("%s: the better reply invents no time, number or day", (_id, c) => {
    const given = specifics([c.incoming, ...c.facts.map((f) => f.text)].join(" "));
    for (const s of specifics(c.better)) expect(given, `${s} in ${c.id}`).toContain(s);
    for (const tag of STYLE_TAGS.filter((t) => t !== "forced_structure")) expect(hasPattern(tag, c.better), tag).toBe(false);
    expect(c.better).not.toContain(c.draft.lines.find((l) => l.kind === "risk")!.text);
  });
});

describe("the main challenge", () => {
  it("uses the situation and draft from the brief", () => {
    expect(CHALLENGE.incoming).toBe("Are we on track for tomorrow's leadership presentation? Anything I should flag?");
    const risk = CHALLENGE.draft.lines.find((l) => l.kind === "risk")!;
    expect(risk.text).toBe("Finance will confirm the figures by 10 AM tomorrow, and we'll be ready for the presentation.");
    expect(CHALLENGE.draft.risk.explanation).toBe("You can promise a status update at 10. You can't promise when Finance will confirm the figures.");
    expect(ORIGINAL_RESPONSE).toBe("Great, I'll tell leadership the final report will be ready by 10.");
  });

  it.each(GOAL_IDS)("%s: the reply keeps the facts and never dates Finance's work", (id) => {
    const g = GOALS[id];
    const text = g.reply;
    expect(text).toMatch(/three/i);
    expect(text).toMatch(/Finance/);
    expect(text).toMatch(/update you by 10 AM( tomorrow)?/);
    expect(text).toContain(g.fix);
    expect(text).not.toMatch(/Finance (?:will|should|expects|is going to)|will be (?:ready|confirmed|resolved)|all four/i);
    for (const s of specifics(text)) expect(["10 am", "three", "four", "two", "tomorrow"]).toContain(s);
    for (const tag of STYLE_TAGS.filter((t) => t !== "forced_structure")) expect(hasPattern(tag, text)).toBe(false);
    expect(g.changed).toContain("goal");
    // What the learner gave can't be credited to the AI.
    expect(g.credit.ai).not.toMatch(/10 AM|don't match|three sections are ready|partial|suggested|part of the report|found|worked out/i);
    expect(`${g.credit.you} ${g.headline}`).not.toMatch(/the risk\b|AI found/i);
    for (const field of ["constraints", "voice"] as const) expect(g.brief[field].startsWith(STARTING_BRIEF[field]!)).toBe(true);
    expect(g.brief.recipient).toBe(STARTING_BRIEF.recipient);
    expect(g.brief.context).toBe(STARTING_BRIEF.context);
    expect(Object.values(g.brief).every(Boolean)).toBe(true);
  });

  it("gives four genuinely different outcomes", () => {
    for (const key of ["reply", "response", "feedback", "headline", "effect"] as const) expect(new Set(GOAL_IDS.map((id) => GOALS[id][key])).size).toBe(4);
    expect(GOALS.decide.reply).toBe(
      "Three sections are ready. Our figures and Finance's don't reconcile, so I wouldn't present a financial conclusion yet. I can update you by 10 AM tomorrow. Would you prefer to present the three completed sections or postpone until the numbers are confirmed?",
    );
    expect(GOALS.decide.response).toBe("Let's present the three completed sections and leave Finance out until the figures are confirmed.");
    expect(GOALS.acknowledge.reply).not.toContain("?");
  });
});

describe("what the learner takes away", () => {
  it("the card is short and has the five fields and the safety line", () => {
    for (const field of ["TO", "GOAL", "CONTEXT", "CONSTRAINTS", "VOICE"]) expect(PROMPT_CARD).toMatch(new RegExp(`^${field}: \\[`, "m"));
    expect(PROMPT_CARD).toContain("Never invent facts or commitments.");
    expect(PROMPT_CARD.split(/\s+/).length).toBeLessThan(160);
    expect(PROMPT_CARD).not.toMatch(/Maya|Finance/);
  });
  it("the workflow request never sends, and asks when unsure", () => {
    expect(WORKFLOW_PROMPT).toContain("Find the email thread about [subject/sender/date]. Draft a reply that [desired outcome], following my email-writing instructions. Don't send it.");
    expect(WORKFLOW_PROMPT).toMatch(/more than one thread matches, ask me/);
    expect(WORKFLOW_PROMPT).toMatch(/unclear, ask me before drafting/);
  });
});
