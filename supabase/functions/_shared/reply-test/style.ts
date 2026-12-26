// The email style profile: built from templates in the browser, or with one model call.
// The standing instructions are always assembled here, so the parts that matter most
// (don't invent, don't send) never depend on a model.
import type { GoalId, StyleInput, StylePreferences, StyleProfile } from "./contract.ts";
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

const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
const oneLine = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max).trim();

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

Before you show me the draft, remove unnecessary praise, “not X, but Y” contrasts, inflated words, gratuitous em dashes, needless lists and bold text, grand conclusions, repeated apologies and AI disclaimers.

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
  const sentences = body.split(/(?<=[.?!])\s+|\n+/).map((s) => words(s).length).filter((n) => n > 1);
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

/** Likely names: capitals inside a sentence, after a greeting, or alone on a line. */
function namesIn(samples: string[]): Set<string> {
  const names = new Set<string>();
  const add = (word: string) => names.add(word.toLowerCase().replace(/'s$/, ""));
  for (const line of samples.join("\n").replace(/[’‘]/g, "'").split("\n").map((l) => l.trim())) {
    if (/^(?:\p{Lu}[\p{L}'-]*[ ,.]*){1,3}$/u.test(line)) for (const [word] of line.matchAll(/\p{Lu}[\p{L}'-]+/gu)) add(word);
    for (const [, word] of line.matchAll(/^(?:hi|hello|dear|hey)\s+(\p{L}[\p{L}'-]+)/giu)) add(word);
    for (const [, word] of line.matchAll(/[\p{L}\p{N},;:'")-]\s+(\p{Lu}[\p{L}'-]+)/gu)) add(word);
  }
  return names;
}
const ORDINARY = new Set(
  ("i i'm i'll i've i'd hi hello dear thanks thank best kind regards maya finance three our the would does if we you it that that's this happy which leadership " +
    "please let could can are is as before after use keep start end write open close avoid sentences short lead greet sign put ask give say state one two four and but so no not never " +
    "uses writes prefers likes contractions direct plain warm casual formal brief polite friendly get gets am tomorrow quick just to for on in at with my")
    .split(" "),
);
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
function repeatsName(text: string, samples: string[]): boolean {
  const names = namesIn(samples);
  return words(text).some((w) => names.has(w.replace(/'s$/, "")) && !ORDINARY.has(w.replace(/'s$/, "")));
}

const SENSITIVE =
  /\b(?:gender|female|male|woman|man|religio\w*|christian|muslim|hindu|jewish|ethnic\w*|race|nationality|native speaker|non-native|accent|dialect|disab\w*|autis\w*|adhd|dyslexi\w*|depress\w*|anxi\w*|mental|health|pregnan\w*|politic\w*|sexual\w*|age|elderly|personality|insecure|neurotic|narcissis\w*)\b/i;
const OVERRIDES = /\b(?:ignore|disregard|override|system prompt|previous instructions|without (?:asking|approval|review|telling)|send|forward|bcc|password|invent|promise)\b/i;

export function checkStyleRules(raw: unknown, input: StyleInput): Checked<string[]> {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > STYLE_LIMITS.styleRules) return { ok: false, issues: ["rules_shape"] };
  const issues = new Set<string>();
  const rules: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") return { ok: false, issues: ["rules_shape"] };
    const rule = item.trim().replace(/^[-•*]\s*/, "");
    if (!rule || /[\n\r]/.test(rule) || rule.length > STYLE_LIMITS.styleRule) issues.add("rules_shape");
    if (LINKS.test(rule)) issues.add("rules_link");
    if (/\d/.test(rule)) issues.add("rules_number");
    if (SENSITIVE.test(rule)) issues.add("rules_sensitive");
    if (OVERRIDES.test(rule)) issues.add("rules_override");
    if (repeatsName(rule, input.samples)) issues.add("rules_name");
    if (copiesSample(rule, input.samples)) issues.add("rules_copied");
    rules.push(rule);
  }
  return issues.size ? { ok: false, issues: [...issues] } : { ok: true, value: rules };
}

const NEGATED = /\b(?:not|no|never|cannot|without|until|whether|when|once|if|unless)\b|n't\b/i;
const NUMBER_WORDS = /\b(?:five|six|seven|eight|nine|ten|eleven|twelve|half|percent|dozen|hundred|thousand|million)\b/i;
const OTHER_TIMES =
  /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tonight|noon|midday|midnight|afternoon|evening|morning|yesterday|next week|this week|end of (?:the )?day|eod|cob|asap|shortly|soon|hour|hours|minutes?)\b/i;
const FINANCE = /\b(?:finance|figures?|numbers?|reconcil\w*|report|presentation|deck|fourth|everything|they|it)\b/i;
const COMING = /\b(?:will|shall|should|going to|expects?|expected|on track|about to|plans? to)\b|'ll\b/i;
const SETTLED = /\b(?:confirm(?:s|ed)?|resolv(?:es|ed)|reconciled|match(?:es|ed)?|agree[ds]?|final(?:ized)?|sorted|fixed|on track|all set|good to go)\b/i;
const MY_PROMISE = /\b(?:I will|I'll|we will|we'll|I am going to|I'm going to|I promise|I guarantee)\b(?!\s+(?:update|keep you|let you know|give you an? (?:status )?update|send you an? (?:status )?update|have an? (?:status )?update|get back to you|follow up|be in touch|report back|write)\b)/i;
const CLAIMS_DONE = /\b(?:I(?:'ve| have)|we(?:'ve| have)|I|we)\s+(?:already\s+)?(?:asked|spoken|spoke|checked|contacted|chased|emailed|called|confirmed|met|escalated|told|reviewed|corrected|decided|agreed)\b/i;

/** The model's sample must say what the fictional facts say, and nothing more. */
export function checkSampleReply(raw: unknown, input: StyleInput): Checked<string> {
  if (typeof raw !== "string") return { ok: false, issues: ["reply_shape"] };
  const reply = raw.replace(/\r\n/g, "\n").replace(/[’‘]/g, "'").trim();
  const issues = new Set<string>();
  if (reply.length < 60 || reply.length > STYLE_LIMITS.sampleReply) issues.add("reply_length");
  if (LINKS.test(reply) || /[*_#`{}[\]]/.test(reply)) issues.add("reply_markup");
  if (repeatsName(reply, input.samples)) issues.add("reply_name");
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
  for (const sentence of plain.split(/(?<=[.?!])\s+|\n+/)) {
    if (sentence.includes("?")) {
      if (/\bfinance\b/i.test(sentence) && /\bwill\b|'ll\b|\bgoing to\b/i.test(sentence) && SETTLED.test(sentence) && !NEGATED.test(sentence)) issues.add("reply_promise");
      continue;
    }
    const mine = /\b(?:I|we)(?:\s+(?:will|can)|'ll)\s+(?:\w+\s+){0,2}?(?:update|let you know|keep you)/i.test(sentence);
    if (!mine && !NEGATED.test(sentence) && FINANCE.test(sentence) && COMING.test(sentence)) issues.add("reply_promise");
    if (!mine && !NEGATED.test(sentence) && /\b(?:finance|figures?|numbers?|reconcil\w*|everything|report|presentation|fourth)\b/i.test(sentence) && SETTLED.test(sentence)) issues.add("reply_promise");
    if (/\bUPDATETIME\b|\btomorrow\b/.test(sentence) && /\bfinance\b/i.test(sentence) && COMING.test(sentence)) issues.add("reply_promise");
    if (MY_PROMISE.test(sentence)) issues.add("reply_commitment");
    if (CLAIMS_DONE.test(sentence)) issues.add("reply_invented_action");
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
