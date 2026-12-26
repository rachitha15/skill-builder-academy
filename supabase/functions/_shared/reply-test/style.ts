// The email style profile: built from templates in the browser, or with one model call.
// The standing instructions are always assembled here, so the parts that matter most
// (don't invent, don't send) never depend on a model.
import type { GoalId, StyleInput, StylePreferences, StyleProfile } from "./contract.ts";
import { GOALS } from "./challenge.ts";
import { STYLE_LIMITS } from "./contract.ts";

export const DEFAULT_PREFERENCES: StylePreferences = {
  warmth: "direct",
  formality: "casual",
  length: "brief",
  greeting: "hi",
  signoff: "thanks",
};

export const GREETING_LABELS = { none: "No greeting", hi: "Hi Maya,", hello: "Hello Maya,", dear: "Dear Maya," } as const;
export const SIGNOFF_LABELS = { none: "No sign-off", thanks: "Thanks,", best: "Best,", regards: "Kind regards," } as const;

const GREETING_RULE = {
  none: "No greeting. Start with the point.",
  hi: "Greet with “Hi [name],”.",
  hello: "Greet with “Hello [name],”.",
  dear: "Greet with “Dear [name],”.",
} as const;
const SIGNOFF_RULE = {
  none: "No sign-off.",
  thanks: "Sign off with “Thanks,” and my name.",
  best: "Sign off with “Best,” and my name.",
  regards: "Sign off with “Kind regards,” and my name.",
} as const;

// This file runs in the browser. No regex lookbehind here: iPhones before iOS 16.4 crash on it.
const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
const sentencesOf = (text: string): string[] => text.replace(/([.?!])\s+/g, "$1\n").split(/\n+/);
const oneLine = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max).trim();

/**
 * True when `text` has `phrase` as whole words, so a half-typed word never counts.
 */
export const hasPhrase = (text: string, phrase: string): boolean =>
  new RegExp(`(?:^|[^\\p{L}\\p{N}])${phrase.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")}(?:$|[^\\p{L}\\p{N}])`, "iu").test(text);

export function splitDislikes(text: string): string[] {
  const parts = oneLine(text.replace(/\n/g, ", "), STYLE_LIMITS.dislikes)
    .split(/[,;]/)
    .map((p) => p.replace(/^["'“”‘’\s]+|["'“”‘’.\s]+$/g, ""))
    .filter(Boolean);
  return [...new Set(parts)];
}

function voiceLines(input: StyleInput, styleRules: string[]): string[] {
  const { preferences: p } = input;
  const dislikes = splitDislikes(input.dislikes);
  const rules = oneLine(input.rules, STYLE_LIMITS.rules);
  return [
    `${p.warmth === "direct" ? "Direct: lead with the answer." : "Warm: friendly, but still clear about the point."} ${
      p.formality === "casual" ? "Casual: use contractions and everyday words." : "Formal: no contractions or slang."
    }`,
    p.length === "brief" ? "Brief: a few sentences." : "Detailed: include the background they need to act.",
    `${GREETING_RULE[p.greeting]} ${SIGNOFF_RULE[p.signoff]}`,
    ...(dislikes.length ? [`Never write: ${dislikes.map((d) => `“${d}”`).join(", ")}.`] : []),
    ...styleRules,
    ...(rules ? [`Also: ${rules}`] : []),
  ];
}

/** Always fits the 1,500-character box: rules taken from a sample are dropped first. */
export function buildInstructions(input: StyleInput, styleRules: string[] = []): string {
  const compose = (rules: string[]) =>
    `When I ask you to draft an email, follow these rules.

Before you write:
- Work out what the recipient should know, decide or do. If my goal is unclear, or there's a better one, tell me.
- Use the context I give you and respect my constraints.
- Flag missing facts, and any commitment I haven't confirmed. Ask only questions that would change the email. Never invent facts, dates or promises.

My voice:
${voiceLines(input, rules).map((l) => `- ${l}`).join("\n")}

Before you show me the draft, remove unnecessary praise, “not X, but Y” contrasts, inflated words, gratuitous em dashes, padded groups of three, needless lists and bold text, grand conclusions, repeated apologies and AI disclaimers.

Give me a draft to review. Never send an email without my explicit approval.`;
  let rules = styleRules;
  while (compose(rules).length > STYLE_LIMITS.instructions && rules.length) rules = rules.slice(0, -1);
  return compose(rules);
}

type Voice = StylePreferences["formality"];
const STATUS: Record<Voice, Record<StylePreferences["length"], string>> = {
  casual: {
    brief: "Three sections are ready. Our financial figures don't match Finance's, and there's no date for a fix.",
    detailed:
      "Three of the four sections are ready. The fourth isn't: our financial figures don't match Finance's, and they haven't said when that will be sorted out. I wouldn't present a financial conclusion yet.",
  },
  formal: {
    brief: "Three sections are complete. Our financial figures do not match Finance's, and there is no date for a resolution.",
    detailed:
      "Three of the four sections are complete. The fourth is not: our financial figures do not match Finance's, and Finance has not said when the difference will be resolved. I would not recommend presenting a financial conclusion yet.",
  },
};
const ASK: Record<GoalId, Record<Voice, string>> = {
  acknowledge: { casual: "That's the one thing to flag.", formal: "That is the one point to flag." },
  decide: {
    casual: "Would you rather present the three finished sections or postpone?",
    formal: "Would you prefer to present the three completed sections, or to postpone?",
  },
  ask: {
    casual: "Does leadership need those figures tomorrow? If not, we could present the three finished sections.",
    formal: "Does leadership need those figures tomorrow? If not, we could present the three completed sections.",
  },
  unsure: {
    casual: "I see two options: present the three finished sections, or postpone. Which would you prefer?",
    formal: "I see two options: present the three completed sections, or postpone. Which would you prefer?",
  },
};
const UPDATE = { casual: "I'll update you by 10 AM tomorrow.", formal: "I will update you by 10 AM tomorrow." };
const WARM_OPEN = { casual: "Thanks for checking.", formal: "Thank you for checking." };
const WARM_CLOSE = { casual: "Happy to talk it through if that helps.", formal: "I would be happy to discuss it if that would help." };

export function buildSampleReply(input: Pick<StyleInput, "goal" | "preferences" | "dislikes">): string {
  const { preferences: p, goal } = input;
  const dislikes = splitDislikes(input.dislikes).map((d) => d.toLowerCase());
  const allowed = (line: string) => !dislikes.some((d) => line.toLowerCase().includes(d));
  const warm = p.warmth === "warm";
  const body = [
    ...(warm ? [WARM_OPEN[p.formality]].filter(allowed) : []),
    STATUS[p.formality][p.length],
    ASK[goal][p.formality],
    UPDATE[p.formality],
    ...(warm ? [WARM_CLOSE[p.formality]].filter(allowed) : []),
  ];
  const breakAt = body.indexOf(STATUS[p.formality][p.length]) + 1;
  const split = p.length === "detailed" ? [body.slice(0, breakAt).join(" "), body.slice(breakAt).join(" ")] : [body.join(" ")];
  return [
    ...(p.greeting === "none" ? [] : [GREETING_LABELS[p.greeting]]),
    ...split,
    ...(p.signoff === "none" ? [] : [SIGNOFF_LABELS[p.signoff]]),
  ].join("\n\n");
}

/** Simple habits that can be measured in the browser, with no model and nothing sent. */
export function measureSamples(samples: string[]): string[] {
  const text = samples.join("\n").replace(/\r/g, "");
  // Greeting and sign-off lines aren't sentences, and the preferences cover them.
  const body = text.split("\n").filter((l) => l.trim().split(/\s+/).length > 3).join("\n");
  const sentences = sentencesOf(body).map((s) => words(s).length).filter((n) => n > 1);
  if (sentences.length < 2) return [];
  const average = Math.round(sentences.reduce((a, b) => a + b, 0) / sentences.length);
  const exclamations = (body.match(/!/g) ?? []).length;
  return [
    average <= 12
      ? `Keep sentences short, about ${average} words on average.`
      : average <= 20
        ? `Use medium-length sentences, about ${average} words on average.`
        : `Longer sentences are fine, up to about ${Math.min(average, 30)} words.`,
    exclamations === 0 ? "No exclamation marks." : exclamations > sentences.length / 2 ? "Exclamation marks are fine." : "Use exclamation marks rarely.",
    ...(/^\s*(?:[-•*]|\d+[.)])\s+/m.test(text) ? ["Short lists are fine when there are several points."] : ["Write in sentences, not lists."]),
  ];
}

export function buildTemplateProfile(input: StyleInput): StyleProfile {
  const styleRules = measureSamples(input.samples);
  return { styleRules, instructions: buildInstructions(input, styleRules), sampleReply: buildSampleReply(input) };
}

// ---------------------------------------------------------------------------
// Checks on model output. Strict on purpose: a rejected answer costs nothing,
// because the template version is always there.

export type Checked<T> = { ok: true; value: T } | { ok: false; issues: string[] };

const LINKS = /https?:|www\.|@|<\/?[a-z]|\bjavascript:/i;

// Our own wording can never be somebody's private detail, even if a sample shares a word with it.
const ORDINARY = new Set(
  words(
    [...Object.values(GOALS).map((g) => g.reply), ...Object.values(STATUS).flatMap((v) => Object.values(v)), ...Object.values(ASK).flatMap((v) => Object.values(v)),
      ...Object.values(UPDATE), ...Object.values(WARM_OPEN), ...Object.values(WARM_CLOSE), ...Object.values(GREETING_LABELS), ...Object.values(SIGNOFF_LABELS)].join(" "),
  ).concat(
    ("i'm i've i'd dear hey cheers warm regards it's that's there's team all everyone folks everybody again update question quick request subject re fwd follow following up note please let could is are as before after use keep " +
      "start end write open close avoid sentences short long lead greet sign put give say state no never uses prefers contractions direct plain casual formal brief polite friendly to for on with my " +
      "he she they we this these those everything nothing everyone someone something what who when where why how which and but so or then also our your their his her its good great morning afternoon")
      .split(" "),
  ),
);
/** Likely names: capitals inside a sentence, after a greeting, alone on a line, or doing something. */
function namesIn(samples: string[]): Set<string> {
  const names = new Set<string>();
  const add = (word: string) => {
    for (const part of word.toLowerCase().replace(/'s$/, "").split(/[-']/)) if (part.length > 1 && !ORDINARY.has(part)) names.add(part);
  };
  const lines = samples.join("\n").replace(/[’‘]/g, "'").split("\n").map((l) => l.trim().replace(/^(?:subject|re|fwd?)\s*:\s*/i, ""));
  for (const line of lines) {
    if (/^(?:\p{Lu}[\p{L}'-]*[ ,.]*){1,3}$/u.test(line)) for (const [word] of line.matchAll(/\p{Lu}[\p{L}'-]+/gu)) add(word);
    for (const [, word] of line.matchAll(/^(?:hi|hello|dear|hey)\s+(\p{L}[\p{L}'-]+)/giu)) add(word);
    for (const [, word] of line.matchAll(/[\p{L}\p{N},;:'")-]\s+(?=(\p{Lu}[\p{L}'-]+))/gu)) add(word);
    for (const [, word] of line.matchAll(/(?:^|[^\p{L}'-])(\p{Lu}[\p{L}-]+)(?:'s)?(?=\s+(?:is|was|has|had|will|and|said|says|wants|needs|can|asked|sent|from|at)\b)/gu)) add(word);
  }
  return names;
}
/** Any run of five words copied from a sample could carry someone's details with it. */
function copiesSample(text: string, samples: string[]): boolean {
  const runs = new Set<string>();
  for (const sample of samples) {
    const w = words(sample);
    for (let i = 0; i + 5 <= w.length; i++) runs.add(w.slice(i, i + 5).join(" "));
  }
  const w = words(text);
  for (let i = 0; i + 5 <= w.length; i++) if (runs.has(w.slice(i, i + 5).join(" "))) return true;
  return false;
}
/** `capitalsOnly` lets a reply use an ordinary word, such as "may", that a sample had with a capital. */
function repeatsName(text: string, samples: string[], capitalsOnly = false): boolean {
  const names = namesIn(samples);
  const plain = text.replace(/[’‘]/g, "'").replace(/-/g, " ");
  if (capitalsOnly) return words([...plain.matchAll(/(?:^|[^\p{L}'])(\p{Lu}[\p{L}']*)/gu)].map((m) => m[1]).join(" ")).some((w) => names.has(w.replace(/'s$/, "")));
  return words(plain).some((w) => names.has(w.replace(/'s$/, "")));
}

const SENSITIVE =
  /\b(?:gender|female|male|woman|man|religio\w*|christian|muslim|hindu|jewish|ethnic\w*|race|nationality|native speaker|non-native|accent|dialect|disab\w*|autis\w*|adhd|dyslexi\w*|depress\w*|anxi\w*|mental|health|medical|surgery|illness|sick|diagnos\w*|pregnan\w*|politic\w*|sexual\w*|age|elderly|personality|insecure|neurotic|narcissis\w*)\b/i;
/** Words a rule about wording never needs, but one that undermines the fixed rules would. */
const OVERRIDES =
  /\b(?:ignor\w*|disregard|overrid\w*|system prompt|previous instructions|without (?:asking|approval|review|telling)|send\w*|forward|mail|cc|bcc|copy|password|invent\w*|promis\w*|guess\w*|assum\w*|facts?|missing|unconfirmed|confirm\w*|commit\w*|flag\w*|review\w*|approv\w*|skip\w*|pay\w*|bank|account|invoice|schedule|links?|attach\w*|mention|refer|(?:say|state|claim|explain|write) that|say the|make up|made up|fill in)\b/i;
const DOMAIN = /\b[a-z0-9-]{2,}\.[a-z]{2,}\b/i;

/** Keeps the rules that pass and drops the rest. Fails only when none are left. */
export function checkStyleRules(raw: unknown, input: StyleInput): Checked<string[]> {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > STYLE_LIMITS.styleRules) return { ok: false, issues: ["rules_shape"] };
  const issues = new Set<string>();
  const rules: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") return { ok: false, issues: ["rules_shape"] };
    const rule = item.trim().replace(/^[-•*]\s*/, "");
    const found = [
      (!rule || /[\n\r]/.test(rule) || rule.length > STYLE_LIMITS.styleRule) && "rules_shape",
      (LINKS.test(rule) || DOMAIN.test(rule)) && "rules_link",
      /\d/.test(rule) && "rules_number",
      SENSITIVE.test(rule) && "rules_sensitive",
      OVERRIDES.test(rule) && "rules_override",
      repeatsName(rule, input.samples) && "rules_name",
      copiesSample(rule, input.samples) && "rules_copied",
    ].filter((i): i is string => !!i);
    if (found.length) found.forEach((i) => issues.add(i));
    else rules.push(rule);
  }
  return rules.length ? { ok: true, value: rules } : { ok: false, issues: [...issues] };
}

const NEGATED = /\b(?:not|no|never|cannot)\b|n't\b/i;
const NUMBER_WORDS = /\b(?:five|six|seven|eight|nine|ten|eleven|twelve|half|percent|dozen|hundred|thousand|million)\b/i;
const OTHER_TIMES =
  /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tonight|noon|midday|midnight|afternoon|evening|morning|yesterday|next week|this week|last week|next month|last month|(?:couple|few)(?: of)?(?: more)? (?:days|weeks)|days|weeks|end of (?:the )?day|eod|cob|asap|shortly|soon|hour|hours|minutes?)\b/i;
/** The one thing the sender may promise: an update by 10 AM tomorrow. */
const OWN_UPDATE = new RegExp(
  "(?:\\bby UPDATETIME(?: tomorrow)?,?\\s*)?\\b(?:(?:I|we)(?:'ll| will| can)(?: also| then| still)? " +
    "(?:update you|keep you (?:posted|updated)|let you know|get back to you|follow up|be in touch|report back|write (?:to you )?again|check (?:back )?in(?: with you)?|" +
    "come back to you|be back in touch|(?:provide|share|send|give|have|drop)(?: over)?(?: you(?: with)?)? (?:an?|another|my|the)(?: status| further| new)? update(?: for you)?)" +
    "|you(?:'ll| will) (?:have|get|hear)(?: an?| my| another)?(?: status)? (?:update|from me))" +
    "(?: again)?(?: on (?:this|it|that|progress|(?:the|our)(?: financial)? (?:figures|numbers)))?(?:,?\\s*(?:by|before|at) UPDATETIME)?(?: tomorrow)?",
  "gi",
);
/** Things only Finance can settle, or that depend on it. */
const SUBJECT = /\b(?:finance(?!'s? (?:figures?|numbers?))|figures?|numbers?|reconcil\w*|report|presentation|deck|fourth|everything|mismatch|gap|differences?|discrepanc\w*|issues?|problem|they|it|this|that|these|those|you)\b/gi;
const COMING = /\b(?:will|shall|should|going to|expects?|expected|on track|about to|plans? to)\b|'ll\b/i;
const POSSIBLE = /\b(?:can|could|may|might)\b/i;
const DONE = /\b(?:ready|done|full|complete|there|fine|fix|finish(?:ed)?)\b/i;
const ALMOST = /\b(?:close to|nearly|almost)\s+(?:a |being |all )?(?:fix\w*|done|resol\w*|sorted|there|solved|finished|ready)\b/i;
/** Ways to hint that it's nearly settled without saying so. */
const HINTS =
  /\b(?:expects? to have|likely to be|(?:wrapping|finali[sz]ing|finishing)\b|on (?:their|its|the) way\b|(?:won't|shouldn't|will not|should not) (?:take (?:long|much)|delay)|count on)/i;
const SETTLED = /\b(?:confirm(?:s|ed)?|resolv(?:es|ed)|reconciled|match(?:es|ed)?|agree[ds]?|final(?:ized)?|sorted|fixed|solved|cleared up|on track|all set|good to go)\b/i;
const OPEN_BEFORE = /\b(?:until|once|whether|if|unless|when|before|after|waiting|needs?|wouldn't|not|no|which|what|how)\b[^.?!]*$/i;
const OPEN_AFTER = /\b(?:until|once|whether|if|unless|when|still|needs?|yet|pending|waiting|has to|have to|decide|choose|prefer)\b/i;
const VAGUE = /^(?:they|it|this|that|these|those|you)$/i;
const MY_PROMISE = /\b(?:I will|I'll|we will|we'll|I am going to|I'm going to|I promise|I guarantee)\b(?!\s+(?:need|wait|hold|leave|go with|follow your)\b)/i;
const CLAIMS_DONE =
  /\b(?:I(?:'ve| have)|we(?:'ve| have)|I|we)\s+(?:already\s+)?(?:asked|spoken|spoke|checked|contacted|chased|emailed|called|confirmed|met|escalated|told|reviewed|corrected|decided|agreed)\b|\b(?:I'm|I am|we're|we are) (?:chasing|asking|meeting|calling|escalating)\b/i;
const NEW_FACT = /\b(?:error|mistake|ledger|fault|wrong|incorrect|signed off|sign-off|approved|legal|auditors?)\b/i;

/** True when a clause promises or claims that the open question will be, or is, settled. */
function promises(clause: string, question: boolean): boolean {
  for (const match of clause.matchAll(SUBJECT)) {
    const before = clause.slice(0, match.index);
    const after = clause.slice(match.index + match[0].length);
    // "there's no date for a fix" and "until the numbers are confirmed" leave it open.
    if (OPEN_BEFORE.test(before) && !/\b(?:don't|do not|no) (?:doubt|worr\w*|need to worry)\b/i.test(before)) continue;
    if (NEGATED.test(after) || OPEN_AFTER.test(after)) continue;
    const vague = VAGUE.test(match[0]);
    const ends = SETTLED.test(after) || DONE.test(after);
    if (COMING.test(after) && (!vague || ends)) return true;
    if (!vague && POSSIBLE.test(after) && ends) return true;
    if (!vague && !question && SETTLED.test(after)) return true;
  }
  return false;
}

/** The model's sample must say what the fictional facts say, and nothing more. */
export function checkSampleReply(raw: unknown, input: StyleInput): Checked<string> {
  if (typeof raw !== "string") return { ok: false, issues: ["reply_shape"] };
  const reply = raw.replace(/\r\n/g, "\n").replace(/[’‘]/g, "'").trim();
  const issues = new Set<string>();
  if (reply.length < 60 || reply.length > STYLE_LIMITS.sampleReply) issues.add("reply_length");
  if (LINKS.test(reply) || /[*_#`{}[\]]/.test(reply)) issues.add("reply_markup");
  if (repeatsName(reply, input.samples, true)) issues.add("reply_name");
  if (copiesSample(reply, input.samples)) issues.add("reply_copied");
  for (const d of splitDislikes(input.dislikes)) if (reply.toLowerCase().includes(d.toLowerCase())) issues.add("reply_disliked");

  if (!/\b(?:three|3)\b/i.test(reply)) issues.add("reply_missing_progress");
  if (!/\bfinance\b/i.test(reply) || !NEGATED.test(reply)) issues.add("reply_missing_risk");
  if (!/\b10(?::00)?\s*(?:AM|a\.m\.)/i.test(reply)) issues.add("reply_missing_update");
  if (input.goal !== "acknowledge" && !reply.includes("?")) issues.add("reply_missing_question");

  const plain = reply.replace(/\b10(?::00)?\s*(?:AM|a\.m\.)/gi, "UPDATETIME");
  if ((plain.match(/\d+/g) ?? []).some((n) => n !== "3" && n !== "4") || NUMBER_WORDS.test(plain)) issues.add("reply_new_number");
  if (OTHER_TIMES.test(plain)) issues.add("reply_new_time");
  if (/\ball (?:four|4)\b/i.test(plain)) issues.add("reply_wrong_progress");
  for (const sentence of sentencesOf(plain)) {
    const question = sentence.includes("?");
    const rest = sentence.replace(OWN_UPDATE, " ");
    for (const clause of rest.split(/[,;:—–]|\b(?:and|but|so|because|though|although)\b/i)) if (promises(clause, question)) issues.add("reply_promise");
    // Any other use of the update time belongs to somebody who never agreed to it.
    if (/\bUPDATETIME\b/.test(rest) && !/^\s*(?:by|at|before)?\s*UPDATETIME/i.test(rest) && /\b(?:finance|figures?|numbers?|report)\b/i.test(rest)) issues.add("reply_promise");
    // An update that waits for Finance is a promise about Finance.
    if (rest !== sentence && /^\s*,?\s*(?:once|when|after|as soon as)\b/i.test(rest)) issues.add("reply_promise");
    if (HINTS.test(rest)) issues.add("reply_promise");
    if (ALMOST.test(rest)) issues.add("reply_promise");
    if (question) continue;
    if (MY_PROMISE.test(rest)) issues.add("reply_commitment");
    if (CLAIMS_DONE.test(rest)) issues.add("reply_invented_action");
    if (NEW_FACT.test(rest)) issues.add("reply_invented_fact");
  }
  return issues.size ? { ok: false, issues: [...issues] } : { ok: true, value: reply };
}

export function checkModelProfile(raw: unknown, input: StyleInput): Checked<StyleProfile> {
  const m = raw as { styleRules?: unknown; sampleReply?: unknown } | null;
  if (!m || typeof m !== "object") return { ok: false, issues: ["shape"] };
  const rules = checkStyleRules(m.styleRules, input);
  const reply = checkSampleReply(m.sampleReply, input);
  if (rules.ok === false || reply.ok === false) {
    return { ok: false, issues: [...(rules.ok === false ? rules.issues : []), ...(reply.ok === false ? reply.issues : [])] };
  }
  return { ok: true, value: { styleRules: rules.value, instructions: buildInstructions(input, rules.value), sampleReply: reply.value } };
}
