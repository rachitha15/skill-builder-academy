// Curated content: deterministic, works offline, never calls a model.
import type { DecisionId, EditExplanation, ReplyContent, RoleId, RoundContent, RoundNumber, Scenario, ToneId } from "./contract.ts";
import { LIMITS, UNSURE_LABEL } from "./contract.ts";
import { getFixture } from "./fixtures/index.ts";
import type { ReplyMarkup, ScenarioFixture, ScenarioTemplate } from "./fixtures/types.ts";
import { isSubstanceTag } from "./taxonomy.ts";

export function buildScenario(template: ScenarioTemplate, scenarioId = template.templateId): Scenario {
  return {
    scenarioId,
    roleId: template.roleId,
    scenarioType: template.scenarioType,
    roundNumber: template.roundNumber,
    recipient: template.recipient,
    title: template.title,
    incoming: template.incoming,
    facts: template.facts.map((f) => ({ ...f })),
  };
}

export function buildCuratedRound(fixture: ScenarioFixture): RoundContent {
  const { a, b, unsure } = fixture.options;
  return {
    scenario: buildScenario(fixture),
    baseline: fixture.curated.baseline,
    audit: fixture.curated.audit.map((item, i) => ({ id: `a${i + 1}`, ...item })),
    aiInsight: fixture.curated.aiInsight,
    decisionQuestion: fixture.decisionQuestion,
    options: [
      { id: "a", label: a.label, tradeoff: a.tradeoff, strategy: a.strategy, allowedFactIds: [...a.allowedFactIds] },
      { id: "b", label: b.label, tradeoff: b.tradeoff, strategy: b.strategy, allowedFactIds: [...b.allowedFactIds] },
      { id: "unsure", label: UNSURE_LABEL, tradeoff: unsure.tradeoff, strategy: unsure.strategy, allowedFactIds: [...unsure.allowedFactIds] },
    ],
  };
}

export const getCuratedRound = (roleId: RoleId, roundNumber: RoundNumber): RoundContent =>
  buildCuratedRound(getFixture(roleId, roundNumber));

/** Turns curated markup into plain text plus the two excerpts it marks. */
export function renderReply(markup: ReplyMarkup, preferProse: boolean): { text: string; addition: string; commitment: string } {
  const laidOut = markup.replace(/\s*\[\[([\s\S]+?)\]\]\s*/g, (_all, body: string) => {
    const items = body.split("|").map((s) => s.trim());
    return preferProse ? ` ${items.join(" ")} ` : `\n\n${items.map((i) => `- ${i}`).join("\n")}\n\n`;
  });
  const addition = /\{\{([\s\S]+?)\}\}/.exec(laidOut)?.[1];
  const commitment = /<<([\s\S]+?)>>/.exec(laidOut)?.[1];
  if (!addition || !commitment) throw new Error("Curated reply is missing its marked excerpts");
  return { text: laidOut.replace(/\{\{|\}\}|<<|>>/g, "").trim(), addition, commitment };
}

/** True when allowing lists changes this reply's layout. */
export const replyHasListForm = (fixture: ScenarioFixture, decisionId: DecisionId, toneId: ToneId): boolean =>
  fixture.curated.branches[decisionId].replies[toneId].includes("[[");

interface ReplyChoices {
  decisionId: DecisionId;
  toneId: ToneId;
  preferProse: boolean;
}

function assemble(fixture: ScenarioFixture, choices: ReplyChoices, edits: (addition: EditExplanation, commitment: string) => EditExplanation[]): ReplyContent {
  const branch = fixture.curated.branches[choices.decisionId];
  const { text, addition, commitment } = renderReply(branch.replies[choices.toneId], choices.preferProse);
  return {
    improvedReply: text,
    aiContribution: branch.aiContribution,
    humanDecision: branch.humanDecision,
    changes: edits({ before: null, after: addition, why: branch.additionWhy, tag: branch.additionTag ?? "useful_addition" }, commitment),
    factIdsUsed: [...fixture.options[choices.decisionId].allowedFactIds],
    remainingAssumptions: [...(branch.assumptions ?? [])],
    alternativeNote: branch.alternativeNote,
    transferLesson: branch.lesson,
  };
}

export function buildCuratedReply(fixture: ScenarioFixture, choices: ReplyChoices): ReplyContent {
  return assemble(fixture, choices, (addition, after) => [
    { ...fixture.curated.commitmentEdit, after },
    addition,
    ...fixture.curated.removals.map((r) => ({ ...r, after: null })),
  ]);
}

export const getCuratedReply = (roleId: RoleId, roundNumber: RoundNumber, choices: ReplyChoices): ReplyContent =>
  buildCuratedReply(getFixture(roleId, roundNumber), choices);

/**
 * Fallback when a live rewrite fails. A live round keeps its template's facts and
 * strategies, so the curated reply still fits that same scenario. Only the "before"
 * excerpts change: they are quoted from the live draft's own audit.
 */
export function composeFallbackReply(round: RoundContent, choices: ReplyChoices): ReplyContent {
  const fixture = getFixture(round.scenario.roleId, round.scenario.roundNumber);
  if (round.baseline === fixture.curated.baseline) return buildCuratedReply(fixture, choices);
  return assemble(fixture, choices, (addition, commitment) => {
    const { text } = renderReply(fixture.curated.branches[choices.decisionId].replies[choices.toneId], choices.preferProse);
    const removals = [...round.audit]
      .filter((a) => a.quote !== null && !text.includes(a.quote))
      .sort((x, y) => Number(isSubstanceTag(y.tag)) - Number(isSubstanceTag(x.tag)))
      .slice(0, 3)
      .map((a) => ({
        before: a.quote,
        after: null,
        why: a.explanation.length <= LIMITS.why ? a.explanation : `${a.explanation.slice(0, LIMITS.why - 1).trimEnd()}…`,
        tag: a.tag,
      }));
    if (removals.length) return [addition, ...removals];
    // A draft whose problems are all omissions has nothing to quote as removed.
    const { why, tag } = fixture.curated.commitmentEdit;
    return [addition, { before: null, after: commitment, why, tag }];
  });
}
