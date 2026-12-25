// Versioned prompts. Change the version string whenever the text changes.
import type { DecisionId, RoundContent, ToneId } from "./contract.ts";
import { AUDIT_TAGS, CHANGE_TAGS, LIMITS, STYLE_TAGS, SUBSTANCE_TAGS } from "./contract.ts";
import type { ScenarioTemplate } from "./fixtures/types.ts";
import { STYLE_PATTERNS, SUBSTANCE_PROBLEMS } from "./taxonomy.ts";

export const ROUND_PROMPT_VERSION = "round-v2";
export const REPLY_PROMPT_VERSION = "reply-v2";

const TAXONOMY = [
  "STYLE TAGS (teaching labels, not a detector; flag only where context makes them undesirable):",
  ...STYLE_TAGS.map((id) => {
    const p = STYLE_PATTERNS[id];
    return `- ${id}: ${p.lookFor}. Principle: ${p.principle}\n  Flag: ${JSON.stringify(p.flag)}\n  Do not flag: ${JSON.stringify(p.keep)}`;
  }),
  "SUBSTANCE TAGS (these outrank style):",
  ...SUBSTANCE_TAGS.map((id) => `- ${id}: ${SUBSTANCE_PROBLEMS[id].lookFor}`),
].join("\n");

export const ROUND_SYSTEM_PROMPT = `You create a fictional workplace learning exercise for Untutorial.
The learner should discover how AI can improve substance while the human retains judgment,
and how AI can remove gratuitous writing habits. Inputs are synthetic template data only.
Never introduce real employers, identities, confidential data, external tools or authority to act.
Preserve facts, uncertainty and permitted actions exactly; use supplied role, type and branch strategies.
Provide a realistic incoming message and a deliberately flawed, PLAUSIBLE sample AI-style reply.
The baseline is explicitly illustrative, not a claim about typical model behavior.
Include 2-5 relevant examples of weak style or substance; one substantive issue must matter.
Do not attempt to include all eight stylistic memes in every draft.
Audit each actual issue using allowed tag, exact verbatim quote from baseline
(or null only for an omission), relevant fact IDs and concise explanation of recipient impact.
Legitimate warmth, necessary vocabulary, actionable lists, useful contrasts and genuine apologies are okay.
Suggest ONE useful improvement the sender might not have considered.
Frame ONE consequential decision with a and b options grounded in supplied strategies and an unsure option.
Explain tradeoffs; don't claim one universally correct. Unsure should clarify or use safe checkpoint.
Return only the required JSON schema. No markdown or extra keys.

LIMITS
- incoming: at most ${LIMITS.incoming} characters. It must ask for the same thing as the supplied incoming message and add no new time, date, amount or fact.
- baseline: ${LIMITS.baselineWords[0]} to ${LIMITS.baselineWords[1]} words. Its flaws may include unsupported claims; everything else you write may not.
- audit: 2 to 6 findings, at least one with a substance tag. Quotes must not overlap. Style findings need a quote and an empty factIds list. Substance findings need at least one fact ID. Explanations: at most ${LIMITS.explanation} characters, plain words, about the effect on the recipient.
- aiInsight: one or two sentences, at most ${LIMITS.insight} characters.
- decisionQuestion: one question, at most ${LIMITS.question} characters.
- labels: at most ${LIMITS.optionLabel} characters. tradeoffs: at most ${LIMITS.tradeoff} characters.

${TAXONOMY}`;

export const REPLY_SYSTEM_PROMPT = `You improve a fictional professional reply for a learner practicing AI-assisted judgment.
The recipient's incoming message, source facts and allowed action strategy are the authority.
The illustrative baseline intentionally contains flaws; DO NOT inherit unsupported claims.
Use the selected decision and tone. Do not choose a different branch or imply a sender acted.
Make the message substantively better by using the selected useful option where appropriate.
If an action is uncertain, distinguish a possible offer, condition or status checkpoint
from a promise. Never fabricate facts, times, completed actions, approvals or delivery dates.
Make the sender sound natural. Calibrate warmth and formality to recipient and selected tone;
use brevity proportional to the task, not a blanket word-count target.
Review the draft for eight patterns (antithesis, glazing, inflated vocabulary,
excessive em dashes, forced structure/triads/bold lists, grand conclusions,
apology spirals, gratuitous AI disclaimers) and remove only unnecessary instances.
Keep all useful facts and next steps; do not sacrifice accuracy for style.
Return a final reply as plain text, one actual AI contribution, one accurate human decision,
two to four concrete before/after changes with exact quotes (null for addition/deletion),
fact IDs used, any unresolved assumption separately, a short alternative note,
and a reusable lesson. Never praise the learner gratuitously or claim the writing
is uniquely identifiable as human/AI. Return JSON only matching the schema.

LIMITS
- Carry out every part of the selected strategy, with its times written the way the facts write them.
- improvedReply: usually 30 to 110 words. Plain text, no markdown bold, no links. Use hyphens for any list. Never write a placeholder such as [Name] or invent a person's name: the recipient has none.
- Say what the sender can do ("I can send ..."), never that it has been done or attached.
- changes[].before must be copied exactly from the baseline; changes[].after exactly from improvedReply; at most ${LIMITS.quote} characters each. why: at most ${LIMITS.why} characters.
- factIdsUsed: only IDs listed in the selected option's allowedFactIds.
- aiContribution, humanDecision, alternativeNote, transferLesson and each assumption: at most ${LIMITS.sentence} characters, speaking to the learner as "you".

${TAXONOMY}`;

export const TONE_GUIDANCE: Record<ToneId, string> = {
  direct_professional: "Direct and professional: answer first, short natural sentences, contractions are fine.",
  warm_conversational: "Warm and conversational: friendly and human, empathy only where it fits, still concise.",
  formal_precise: "Formal and precise: full sentences, exact terms and times, no contractions, no decorative courtesy.",
};

const wrap = (data: unknown) => `<exercise_data>\n${JSON.stringify(data, null, 1)}\n</exercise_data>`;
/** What to change for the checks whose code alone doesn't say. */
const REPAIR_HINTS: Record<string, string> = {
  branch_requirement_missing: "the reply leaves out part of the selected strategy; cover every part, using its key words and its times",
  other_branch_leaked: "the reply offers something from an option that wasn't selected",
  invented_specifics: "a time, date, amount or count isn't in the facts",
  claims_completed_action: "the reply says something was already done; say what the sender can do",
  promises_outcome: "the reply promises a result the sender doesn't control; promise an update instead",
  placeholder_or_invented_name: "the reply has a placeholder or a made-up name; open without a name and add no signature",
  fact_outside_branch: "factIdsUsed has an ID that isn't in allowedFactIds",
  before_not_in_baseline: "changes[].before must be copied exactly from the baseline",
  after_not_in_reply: "changes[].after must be copied exactly from improvedReply",
  claimed_edit_not_made: "changes[].before is still in improvedReply",
  audit_quote_not_in_baseline: "each quote must be copied exactly from the baseline",
};
const repairNote = (issues: string[]) =>
  issues.length
    ? `\n\nA previous attempt was rejected by automatic checks:\n${issues.map((i) => `- ${i}${REPAIR_HINTS[i] ? `: ${REPAIR_HINTS[i]}` : ""}`).join("\n")}\nReturn a corrected version.`
    : "";

export function roundUserPrompt(t: ScenarioTemplate, issues: string[] = []): string {
  return wrap({
    roleId: t.roleId,
    scenarioType: t.scenarioType,
    templateId: t.templateId,
    recipient: t.recipient,
    recipientNeed: t.recipientNeed,
    incoming: t.incoming,
    facts: t.facts,
    decisionQuestion: t.decisionQuestion,
    branchStrategies: { a: t.options.a.strategy, b: t.options.b.strategy, unsure: t.options.unsure.strategy },
  }) + repairNote(issues);
}

export function replyUserPrompt(
  round: RoundContent,
  t: ScenarioTemplate,
  choices: { decisionId: DecisionId; toneId: ToneId; preferProse: boolean },
  issues: string[] = [],
): string {
  const option = round.options.find((o) => o.id === choices.decisionId);
  return wrap({
    recipient: round.scenario.recipient,
    recipientNeed: t.recipientNeed,
    incoming: round.scenario.incoming,
    facts: round.scenario.facts,
    baseline: round.baseline,
    selectedDecision: { label: option?.label, strategy: option?.strategy, allowedFactIds: option?.allowedFactIds },
    otherOptions: round.options.filter((o) => o.id !== choices.decisionId).map((o) => o.label),
    tone: TONE_GUIDANCE[choices.toneId],
    layout: choices.preferProse
      ? "The learner prefers prose. Use a list only if the recipient truly needs one."
      : "Short lists are welcome where they help the recipient scan or act.",
  }) + repairNote(issues);
}

// JSON Schemas for the provider. Length and count limits aren't supported there, so
// they are stated in the prompt and enforced afterwards by validation.ts.
const str = { type: "string" } as const;
const nullableStr = { type: ["string", "null"] } as const;
const strings = { type: "array", items: str } as const;
const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

export const ROUND_OUTPUT_SCHEMA = object({
  incoming: str,
  baseline: str,
  audit: { type: "array", items: object({ tag: { type: "string", enum: [...AUDIT_TAGS] }, quote: nullableStr, explanation: str, factIds: strings }) },
  aiInsight: str,
  decisionQuestion: str,
  options: object({
    a: object({ label: str, tradeoff: str }),
    b: object({ label: str, tradeoff: str }),
    unsure: object({ tradeoff: str }),
  }),
});

export const REPLY_OUTPUT_SCHEMA = object({
  improvedReply: str,
  aiContribution: str,
  humanDecision: str,
  changes: { type: "array", items: object({ before: nullableStr, after: nullableStr, why: str, tag: { type: "string", enum: [...CHANGE_TAGS] } }) },
  factIdsUsed: strings,
  remainingAssumptions: strings,
  alternativeNote: str,
  transferLesson: str,
});
