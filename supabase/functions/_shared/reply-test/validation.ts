// Cross-field and semantic checks that a schema can't express.
//
// These catch bounded, known failure modes: bad quotes, invented times and amounts,
// claims that something was already sent, promises about outcomes nobody controls.
// They do NOT prove a reply is factually correct. That is why live output also needs
// a human review before launch, and why anything that fails here is replaced by
// curated content.
import type { DecisionId, ReplyContent, RoundContent } from "./contract.ts";
import { DECISION_IDS, LIMITS, replyContentSchema, roundContentSchema } from "./contract.ts";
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

/** "10:00 a.m." and "10am" both become "10 AM", so a correct time never fails on its format. */
export function normaliseTimes(text: string): string {
  return text.replace(/\b(\d{1,2}(?::\d{2})?)\s*([ap])\.?\s?m\b\.?/gi, (_all, time: string, half: string) => `${time.replace(":00", "")} ${half.toUpperCase()}M`);
}

function specifics(text: string): string[] {
  return (normaliseTimes(text).match(SPECIFICS) ?? []).map((raw) => {
    const s = raw.toLowerCase().replace(/\s+/g, "").replace(/[.,:]+$/, "");
    return NUMBER_WORDS[s] ?? s;
  });
}

/** Times, dates, amounts and counts in `text` that never appear in `source`. */
export function novelSpecifics(text: string, source: string): string[] {
  const allowed = new Set(specifics(source));
  return [...new Set(specifics(text).filter((s) => !allowed.has(s)))];
}

const ALREADY_DONE = [
  /\b(?:I|we)(?:'ve| have) (?:already |just |now )?(?:sent|shared|attached|submitted|emailed|closed|deployed|released|published|approved|paid|booked|opened|arranged|scheduled|forwarded|processed|refunded|dispatched|fixed|resolved|asked|contacted|spoken|started|requested|checked|swapped|replaced|left|marked|raised|reviewed|chased)\b/i,
  /\b(?:I|we) (?:already |just )?(?:sent|shared|attached|submitted|emailed|closed|deployed|approved|paid|booked|forwarded|refunded|dispatched|asked|contacted|requested|checked|swapped|chased)\b/i,
  /\b(?:is|are) (?:already |now )?on (?:its|their|the) way\b/i,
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
  // "the final version ... by 10 AM", but not "an update on the final version by 10 AM"
  /\b(?:final|finished|completed?|full|confirmed) (?:version|report|document|summary|file|release|copy|figures?|numbers?|plan|checklist|reconciliation|budget|campaign|notes)\b(?:(?!\b(?:update|status|let you know)\b)[^.;])*?\b(?:by|before|today|tonight|tomorrow)\b/i,
  /\b(?:I|we)(?:'ll| will) (?:close|pay|deploy|finali[sz]e|complete|finish|fix|resolve)\b/i,
  /\b(?:I|we)(?:'ll| will) have (?:it|this|them|everything) (?:closed|paid|finali[sz]ed|finished|fixed|resolved|matched|ready|approved|confirmed|done)\b/i,
  /\byou(?:'ll| will) have (?:it|them|the [a-z ]+?) (?:by|tomorrow|this week|on (?:mon|tues|wednes|thurs|fri)day)\b/i,
  // Someone else's action, promised on their behalf.
  /\b(?!(?:I|we|you)\b)[a-z]+(?:'ll| will) (?:confirm|approve|sign off|reply|respond|deliver|arrive|finish|reach)\b/i,
];
// A claim is only excused by a "not" or "if" that governs it: in the same clause before
// it, or a condition right after it ("will be final once Finance confirms").
const EXCUSED_BEFORE = /(?:\b(?:not|never|no|cannot|unable|whether|when|if|once|until|before|unless|after)\b|n't\b)[^,;:—–]*$/i;
const EXCUSED_BY_OPENING = /^(?:once|when|if|after|until|unless|as soon as)\b[^,]*,/i;
const EXCUSED_AFTER = /^[^,;:—–]{0,30}?\b(?:once|when|if|after|unless|until|as soon as)\b(?! \d)/i;
// "If you send the form, it will be paid this week": the "if" doesn't excuse the date.
const DATED = /\b(?:tomorrow|tonight|this (?:week|month)|by \d|by (?:mon|tues|wednes|thurs|fri)day)\b/i;
const NEVER_EXCUSED = /^(?:attached|enclosed|guarantee|rest assured)/i;

function claims(sentence: string, patterns: RegExp[], conditional: boolean): boolean {
  return patterns.some((pattern) =>
    [...sentence.matchAll(new RegExp(pattern.source, "gi"))].some((match) => {
      if (NEVER_EXCUSED.test(match[0])) return true;
      const before = sentence.slice(0, match.index);
      const after = sentence.slice(match.index + match[0].length);
      if (EXCUSED_BEFORE.test(before)) return false;
      return !(conditional && ((EXCUSED_BY_OPENING.test(sentence) && !DATED.test(after)) || EXCUSED_AFTER.test(after)));
    }),
  );
}

/** Sentences that claim finished actions or promise outcomes the sender can't control. */
export function unsafeCommitments(text: string): string[] {
  const all = sentences(text.replace(/’/g, "'"));
  return [
    ...(all.some((s) => claims(s, ALREADY_DONE, false)) ? ["claims_completed_action"] : []),
    ...(all.some((s) => claims(s, GUARANTEE, true)) ? ["promises_outcome"] : []),
  ];
}

const NEGATED = /(?:\b(?:not|never|cannot|without)\b|n't\b)(?:(?!\b(?:but|so|and)\b)[^,;:.!?\n—–])*$/i;
/** True when `pattern` appears and isn't being declined ("I'd rather not send it today"). */
const offers = (text: string, pattern: string): boolean =>
  [...text.matchAll(new RegExp(pattern, "gi"))].some((m) => !NEGATED.test(text.slice(0, m.index)));

const PLACEHOLDER = /\[[A-Za-z][^\]\n]{0,40}\]/;
const GREETS_A_NAME = /^(?:Hi|Hello|Hey|Dear) (?!Team\b|All\b|Everyone\b|There\b)[A-Z][a-z]+/;
const withoutListNumbers = (text: string): string => text.replace(/^\s*\d+[.)]\s+/gm, "");

const MARKUP = /<\/?[a-z][^>]*>|\bhttps?:|\bwww\.|\]\(|```/i;
const EMAIL = /[\w.+-]+@[\w-]+\.\w+/;

export function sourceText(t: ScenarioTemplate): string {
  return [t.title, t.incoming, ...t.facts.map((f) => f.text), ...DECISION_IDS.flatMap((id) => [t.options[id].strategy, t.options[id].tradeoff])].join("\n");
}

/** Like novelSpecifics, but lets commentary count things ("Four apologies and no status"). */
const inventedInCommentary = (text: string, source: string): string[] =>
  novelSpecifics(text, source).filter((s) => !/^(?:[1-9]|10)$/.test(s));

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
  const explanations = round.audit.map((a) => a.explanation).join("\n");
  if (novelSpecifics(prose.join("\n"), source).length || inventedInCommentary(explanations, `${source}\n${round.baseline}`).length) {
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
  const matchable = normaliseTimes(text).replace(/’/g, "'");
  for (const pattern of rule.must) if (!new RegExp(pattern, "i").test(matchable)) issues.push("branch_requirement_missing");
  for (const pattern of rule.mustNot ?? []) if (offers(matchable, pattern)) issues.push("other_branch_leaked");

  const commentary = [
    reply.aiContribution, reply.humanDecision, reply.alternativeNote, reply.transferLesson,
    ...reply.remainingAssumptions, ...reply.changes.map((c) => c.why),
  ].join("\n");
  const source = sourceText(template) + "\n" + round.scenario.incoming;
  if (novelSpecifics(withoutListNumbers(text), source).length || inventedInCommentary(commentary, `${source}\n${round.baseline}\n${text}`).length) issues.push("invented_specifics");
  issues.push(...unsafeCommitments(text));
  if (MARKUP.test(text + "\n" + commentary) || /\*\*/.test(text) || EMAIL.test(text + commentary)) issues.push("markup_or_contact_details");
  if (PLACEHOLDER.test(text) || GREETS_A_NAME.test(text)) issues.push("placeholder_or_invented_name");
  // The one style pattern that is never right in a message a person sends.
  if (softStyleChecks(text).includes("ai_disclaimer")) issues.push("ai_disclaimer");

  return issues.length ? { ok: false, issues: [...new Set(issues)] } : { ok: true, value: reply };
}
