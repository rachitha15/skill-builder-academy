// Cross-field and semantic checks that a schema can't express.
//
// These catch bounded, known failure modes: bad quotes, invented times and amounts,
// claims that something was already sent, promises about outcomes nobody controls.
// They do NOT prove a reply is factually correct. That is why live output also needs
// a human review before launch, and why anything that fails here is replaced by
// curated content.
import type { DecisionId, ReplyContent, RoundContent } from "./contract.ts";
import { LIMITS, replyContentSchema, roundContentSchema } from "./contract.ts";
import type { ScenarioTemplate } from "./fixtures/types.ts";
import { isStyleTag, isSubstanceTag, softStyleChecks } from "./taxonomy.ts";

export type Validated<T> = { ok: true; value: T } | { ok: false; issues: string[] };

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

function sentences(text: string): string[] {
  return text.split(/(?<=[.?!])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
}

const NUMBER_WORDS: Record<string, string> = {
  two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  eleven: "11", twelve: "12", fifteen: "15", twenty: "20", thirty: "30",
};
const SPECIFICS = new RegExp(
  [
    "[₹$€£]\\s?\\d[\\d,.]*",
    "\\d+(?:[.,:]\\d+)*\\s?(?:%|am\\b|pm\\b|k\\b)?",
    `\\b(?:${Object.keys(NUMBER_WORDS).join("|")})\\b`,
    "\\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\\b",
    "\\b(?:january|february|march|april|june|july|august|september|october|november|december)\\b",
    "\\b(?:tonight|this (?:morning|afternoon|evening|week|month)|next (?:week|month|quarter)|end of (?:the )?(?:day|week|month)|eod|eow|noon|midnight|within the hour)\\b",
    "\\b(?:today|tomorrow|yesterday)\\b",
  ].join("|"),
  "gi",
);

function specifics(text: string): string[] {
  return (text.match(SPECIFICS) ?? []).map((raw) => {
    const s = raw.toLowerCase().replace(/\s+/g, "").replace(/[.,:]+$/, "");
    return NUMBER_WORDS[s] ?? s;
  });
}

/** Times, dates, amounts and counts in `text` that never appear in `source`. */
export function novelSpecifics(text: string, source: string): string[] {
  const allowed = new Set(specifics(source));
  return [...new Set(specifics(text).filter((s) => !allowed.has(s)))];
}

const HEDGE = /\b(?:not|n't|can't|cannot|unable|whether|when|if|once|until|before|would|unless)\b|n't\b/i;
const ALREADY_DONE = [
  /\b(?:I|we)(?:'ve| have) (?:already |just |now )?(?:sent|shared|attached|submitted|emailed|closed|deployed|released|published|approved|paid|booked|opened|arranged|scheduled|forwarded|processed|refunded|dispatched|fixed|resolved)\b/i,
  /\b(?:I|we) (?:already |just )(?:sent|shared|attached|submitted|closed|deployed|approved|paid|booked)\b/i,
  /\b(?:attached|enclosed)\b/i,
  /\bplease find\b/i,
  /\b(?:has|have) (?:now |already )?been (?:sent|approved|confirmed|signed off|finali[sz]ed|resolved|fixed|paid|closed|deployed|shared)\b/i,
  /\b(?:is|are) (?:now )?(?:approved|confirmed|resolved|fixed|fully closed|signed off)\b/i,
];
const GUARANTEE = [
  /\bguarantee(?:d|s)?\b/i,
  /\brest assured\b/i,
  /\b(?:I|we)(?:'ll| will) (?:definitely|certainly|absolutely|make sure|ensure)\b/i,
  /\b(?:will|'ll) be (?:final|finished|complete|completed|confirmed|fixed|resolved|delivered|paid|approved|closed|matched|ready|signed off)\b/i,
  /\b(?:deliver|finish|complete|finali[sz]e|send|have|share|get) (?:you |it |the |a )*final\b(?:(?!update|status|let you know)[^.])*\b(?:by|tomorrow|today)\b/i,
];

/** Sentences that claim finished actions or promise outcomes the sender can't control. */
export function unsafeCommitments(text: string): string[] {
  const issues: string[] = [];
  for (const s of sentences(text)) {
    if (HEDGE.test(s) && !/\b(?:guarantee|rest assured|attached|enclosed)\b/i.test(s)) continue;
    if (ALREADY_DONE.some((re) => re.test(s))) issues.push("claims_completed_action");
    if (GUARANTEE.some((re) => re.test(s))) issues.push("promises_outcome");
  }
  return [...new Set(issues)];
}

const MARKUP = /<\/?[a-z][^>]*>|\bhttps?:|\bwww\.|\]\(|```/i;
const EMAIL = /[\w.+-]+@[\w-]+\.\w+/;

export function sourceText(t: ScenarioTemplate): string {
  return [t.title, t.incoming, ...t.facts.map((f) => f.text), t.options.a.strategy, t.options.b.strategy, t.options.unsure.strategy].join("\n");
}

function schemaIssues(error: { issues: { path: (string | number)[]; code: string }[] }): string[] {
  return error.issues.slice(0, 8).map((i) => `schema:${i.path.join(".") || "root"}:${i.code}`);
}

/** Validates a round and pins every canonical field to its template. */
export function validateRound(input: unknown, template: ScenarioTemplate): Validated<RoundContent> {
  const parsed = roundContentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: schemaIssues(parsed.error) };
  const round = parsed.data as RoundContent;
  const issues: string[] = [];
  const { scenario } = round;

  if (
    scenario.roleId !== template.roleId ||
    scenario.scenarioType !== template.scenarioType ||
    scenario.roundNumber !== template.roundNumber ||
    scenario.recipient !== template.recipient ||
    scenario.title !== template.title ||
    JSON.stringify(scenario.facts.map((f) => [f.id, f.kind, f.text])) !==
      JSON.stringify(template.facts.map((f) => [f.id, f.kind, f.text]))
  ) issues.push("canonical_scenario_changed");
  for (const option of round.options) {
    const rule = template.options[option.id];
    if (option.strategy !== rule.strategy || option.allowedFactIds.join() !== rule.allowedFactIds.join()) {
      issues.push(`canonical_strategy_changed:${option.id}`);
    }
  }

  const kinds = scenario.facts.map((f) => f.kind);
  if (!kinds.includes("unknown") || !kinds.includes("permitted_action")) issues.push("facts_missing_kind");
  const factIds = new Set(scenario.facts.map((f) => f.id));
  if (factIds.size !== scenario.facts.length) issues.push("duplicate_fact_id");

  const words = wordCount(round.baseline);
  if (words < LIMITS.baselineWords[0] || words > LIMITS.baselineWords[1]) issues.push("baseline_length");

  const seen = new Set<string>();
  const ids = new Set<string>();
  for (const item of round.audit) {
    if (ids.has(item.id)) issues.push("duplicate_audit_id");
    ids.add(item.id);
    if (item.quote === null) {
      if (isStyleTag(item.tag)) issues.push("style_finding_needs_quote");
    } else if (!round.baseline.includes(item.quote)) issues.push("audit_quote_not_in_baseline");
    if (item.factIds.some((id) => !factIds.has(id))) issues.push("unknown_fact_id");
    if (isSubstanceTag(item.tag) && item.factIds.length === 0) issues.push("substance_finding_needs_fact");
    const key = item.quote ?? `omission:${item.tag}`;
    if (seen.has(key)) issues.push("duplicate_finding");
    seen.add(key);
  }
  if (!round.audit.some((i) => isSubstanceTag(i.tag))) issues.push("no_substantive_finding");

  const source = sourceText(template);
  const prose = [scenario.incoming, round.aiInsight, round.decisionQuestion, ...round.options.flatMap((o) => [o.label, o.tradeoff])];
  if (novelSpecifics(prose.join("\n"), source + "\n" + template.options.a.tradeoff + "\n" + template.options.b.tradeoff + "\n" + template.options.unsure.tradeoff).length) {
    issues.push("invented_specifics");
  }
  const all = [...prose, round.baseline, ...round.audit.map((a) => a.explanation)].join("\n");
  if (MARKUP.test(all) || EMAIL.test(all)) issues.push("markup_or_contact_details");

  return issues.length ? { ok: false, issues: [...new Set(issues)] } : { ok: true, value: round };
}

export function validateReply(
  input: unknown,
  round: RoundContent,
  template: ScenarioTemplate,
  decisionId: DecisionId,
): Validated<ReplyContent> {
  const parsed = replyContentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: schemaIssues(parsed.error) };
  const reply = parsed.data as ReplyContent;
  const issues: string[] = [];
  const rule = template.options[decisionId];
  const text = reply.improvedReply;

  const words = wordCount(text);
  if (words < LIMITS.replyWords[0] || words > LIMITS.replyWords[1]) issues.push("reply_length");

  for (const change of reply.changes) {
    if (change.before === null && change.after === null) issues.push("empty_change");
    if (change.before !== null && !round.baseline.includes(change.before)) issues.push("before_not_in_baseline");
    if (change.after !== null && !text.includes(change.after)) issues.push("after_not_in_reply");
    if (change.before !== null && text.includes(change.before)) issues.push("claimed_edit_not_made");
  }
  if (new Set(reply.changes.map((c) => `${c.before}|${c.after}`)).size !== reply.changes.length) issues.push("duplicate_change");
  if (reply.factIdsUsed.some((id) => !rule.allowedFactIds.includes(id))) issues.push("fact_outside_branch");

  // Branch rules: the selected strategy must be visible and the other must not leak in.
  for (const pattern of rule.must) if (!new RegExp(pattern, "i").test(text)) issues.push("branch_requirement_missing");
  for (const pattern of rule.mustNot ?? []) if (new RegExp(pattern, "i").test(text)) issues.push("other_branch_leaked");

  const commentary = [
    reply.aiContribution, reply.humanDecision, reply.alternativeNote, reply.transferLesson,
    ...reply.remainingAssumptions, ...reply.changes.map((c) => c.why),
  ].join("\n");
  const source = sourceText(template) + "\n" + round.scenario.incoming;
  if (novelSpecifics(text, source).length) issues.push("invented_specifics");
  issues.push(...unsafeCommitments(text));
  if (MARKUP.test(text + "\n" + commentary) || /\*\*/.test(text) || EMAIL.test(text + commentary)) issues.push("markup_or_contact_details");
  // The one style pattern that is never right in a message a person sends.
  if (softStyleChecks(text).includes("ai_disclaimer")) issues.push("ai_disclaimer");

  return issues.length ? { ok: false, issues: [...new Set(issues)] } : { ok: true, value: reply };
}
