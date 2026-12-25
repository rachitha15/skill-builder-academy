import { describe, expect, it } from "vitest";
import { DECISION_IDS, ROLE_IDS, STYLE_TAGS, TONE_IDS } from "../../../supabase/functions/_shared/reply-test/contract";
import { buildCuratedReply, buildCuratedRound, composeFallbackReply, replyHasListForm } from "../../../supabase/functions/_shared/reply-test/curated";
import { FIXTURES, getFixture, getFixtureById } from "../../../supabase/functions/_shared/reply-test/fixtures/index";
import { softStyleChecks } from "../../../supabase/functions/_shared/reply-test/taxonomy";
import { validateReply, validateRound } from "../../../supabase/functions/_shared/reply-test/validation";

const every = FIXTURES.flatMap((fixture) =>
  DECISION_IDS.flatMap((decisionId) =>
    TONE_IDS.flatMap((toneId) =>
      [true, false].map((preferProse) => ({ fixture, decisionId, toneId, preferProse, name: `${fixture.templateId} / ${decisionId} / ${toneId} / prose=${preferProse}` })),
    ),
  ),
);

describe("fixture coverage", () => {
  it("has a manager update and a different transfer scenario for all seven roles", () => {
    expect(FIXTURES).toHaveLength(14);
    for (const role of ROLE_IDS) {
      const [one, two] = [getFixture(role, 1), getFixture(role, 2)];
      expect(one.scenarioType).toBe("manager_update");
      expect(two.scenarioType).not.toBe("manager_update");
      expect(two.incoming).not.toBe(one.incoming);
      expect(two.decisionQuestion).not.toBe(one.decisionQuestion);
      expect(getFixtureById(one.templateId)).toBe(one);
    }
    expect(new Set(FIXTURES.map((f) => f.templateId)).size).toBe(14);
    expect(new Set(FIXTURES.map((f) => f.scenarioType)).size).toBe(4);
  });

  it("covers all eight style patterns across the set, but never all eight in one draft", () => {
    const all = new Set(FIXTURES.flatMap((f) => f.curated.audit.map((a) => a.tag)));
    for (const tag of STYLE_TAGS) expect(all.has(tag), tag).toBe(true);
    for (const f of FIXTURES) {
      const styles = f.curated.audit.filter((a) => (STYLE_TAGS as readonly string[]).includes(a.tag));
      expect(styles.length).toBeLessThan(STYLE_TAGS.length);
    }
  });
});

describe.each(FIXTURES.map((f) => [f.templateId, f] as const))("round %s", (_id, fixture) => {
  it("passes schema, exact-quote and grounding validation", () => {
    const result = validateRound(buildCuratedRound(fixture), fixture);
    expect(result.ok ? [] : (result as { issues: string[] }).issues).toEqual([]);
  });
  it("quotes don't overlap, so every highlight can be shown", () => {
    const spans = fixture.curated.audit
      .filter((a) => a.quote)
      .map((a) => [fixture.curated.baseline.indexOf(a.quote!), a.quote!.length] as const)
      .sort((x, y) => x[0] - y[0]);
    for (let i = 1; i < spans.length; i++) expect(spans[i][0]).toBeGreaterThanOrEqual(spans[i - 1][0] + spans[i - 1][1]);
  });
  it("gives different replies for each decision and each tone", () => {
    const texts = DECISION_IDS.flatMap((d) => TONE_IDS.map((t) => buildCuratedReply(fixture, { decisionId: d, toneId: t, preferProse: true }).improvedReply));
    expect(new Set(texts).size).toBe(9);
  });
});

describe("curated replies", () => {
  it.each(every.map((c) => [c.name, c] as const))("%s is grounded", (_name, { fixture, ...choices }) => {
    const round = buildCuratedRound(fixture);
    const reply = buildCuratedReply(fixture, choices);
    const result = validateReply(reply, round, fixture, choices.decisionId);
    expect(result.ok ? [] : (result as { issues: string[] }).issues, reply.improvedReply).toEqual([]);
    expect(softStyleChecks(reply.improvedReply), "improved reply shows a slop pattern").toEqual([]);
    expect(reply.improvedReply).not.toMatch(/[{}<>|[\]]/);
    expect(reply.changes.length).toBeGreaterThanOrEqual(2);
  });

  it("uses a list only where the learner allows it and the content earns it", () => {
    const f = getFixture("operations", 2);
    expect(replyHasListForm(f, "a", "direct_professional")).toBe(true);
    const list = buildCuratedReply(f, { decisionId: "a", toneId: "direct_professional", preferProse: false }).improvedReply;
    const prose = buildCuratedReply(f, { decisionId: "a", toneId: "direct_professional", preferProse: true }).improvedReply;
    expect(list.match(/^- /gm)).toHaveLength(3);
    expect(prose).not.toMatch(/^- /m);
  });

  it("matches the PRD's worked example", () => {
    const reply = (decisionId: "a" | "b" | "unsure") =>
      buildCuratedReply(getFixture("general", 1), { decisionId, toneId: "direct_professional", preferProse: true }).improvedReply;
    expect(reply("a")).toBe("The draft is ready. I can send it today for review with two Finance figures marked pending. I'll update you by 10 AM tomorrow.");
    expect(reply("b")).toBe("The draft is ready, but two Finance figures are still unconfirmed. I'll hold off on sharing the final version and update you by 10 AM tomorrow.");
    expect(reply("unsure")).toBe("The draft is ready; two Finance figures are still pending. I can send a review copy today if that helps, or update you by 10 AM tomorrow on the final version.");
  });
});

describe("fallback for a live round", () => {
  it("keeps the same scenario and quotes the live draft, not the curated one", () => {
    const f = getFixture("finance", 1);
    const curated = buildCuratedRound(f);
    const baseline = `Hello, everything is completely closed and there is nothing left to do here. ${"This is filler text for a longer draft. ".repeat(8)}`.trim();
    const live = { ...curated, baseline, audit: [
      { id: "a1", tag: "unsupported_claim" as const, quote: "everything is completely closed", explanation: "Two entries are unmatched.", factIds: ["f2"] },
      { id: "a2", tag: "ambiguity" as const, quote: "nothing left to do here", explanation: "It hides the open work.", factIds: ["f2"] },
    ] };
    for (const decisionId of DECISION_IDS) {
      const reply = composeFallbackReply(live, { decisionId, toneId: "formal_precise", preferProse: true });
      const result = validateReply(reply, live, f, decisionId);
      expect(result.ok ? [] : (result as { issues: string[] }).issues).toEqual([]);
      expect(reply.changes.some((c) => c.before === "everything is completely closed")).toBe(true);
    }
  });
});
