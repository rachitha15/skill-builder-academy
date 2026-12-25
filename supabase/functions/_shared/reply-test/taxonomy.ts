// The audit framework: eight style patterns plus eight substantive problems.
// These are teaching labels, not a detector. Never derive an "AI-written" score.
import type { AuditTag, ChangeTag, StyleTag, SubstanceTag } from "./contract.ts";
import { STYLE_TAGS, SUBSTANCE_TAGS } from "./contract.ts";

export interface StylePattern {
  id: StyleTag;
  label: string;
  lookFor: string;
  principle: string;
  /** Short imperative used in the exported checklist. */
  rule: string;
  /** A case worth flagging. */
  flag: string;
  /** A legitimate use that must not be flagged. */
  keep: string;
}

export const STYLE_PATTERNS: Record<StyleTag, StylePattern> = {
  antithesis: {
    id: "antithesis",
    label: "Dramatic contrast",
    lookFor: "“Not X, but Y” used for effect",
    principle: "Say the intended thing directly unless the contrast clarifies something.",
    rule: "“not X, but Y” contrasts that only add drama",
    flag: "This isn't just about closing a task, it's about building trust.",
    keep: "The invoice is for March, not April.",
  },
  glazing: {
    id: "glazing",
    label: "Overpraise",
    lookFor: "Praise or agreement out of proportion to the message",
    principle: "Match warmth to the relationship and the moment.",
    rule: "praise the message didn't earn",
    flag: "Thank you for asking such an insightful question!",
    keep: "Thanks for covering my shift yesterday.",
  },
  inflated_vocabulary: {
    id: "inflated_vocabulary",
    label: "Inflated words",
    lookFor: "Pivotal, testament, underscore, delve, realm, tapestry as ornament",
    principle: "Prefer precise everyday words, and keep the technical terms you need.",
    rule: "ornamental words such as pivotal, testament, underscore and delve",
    flag: "This pivotal milestone is a testament to our synergy.",
    keep: "The API returns a 404 when the record is missing.",
  },
  em_dash_overuse: {
    id: "em_dash_overuse",
    label: "Too many dashes",
    lookFor: "Repeated dramatic pauses or long chained clauses",
    principle: "Punctuate for clarity. One dash that earns its place is fine.",
    rule: "repeated dashes used as dramatic pauses",
    flag: "The plan — our plan — is ready — and it shows.",
    keep: "The venue is booked for Tuesday — the smaller room, not the hall.",
  },
  forced_structure: {
    id: "forced_structure",
    label: "Forced structure",
    lookFor: "Triads, bold labels or bullets wrapped around one short point",
    principle: "Use structure only when it helps someone scan or act.",
    rule: "bullets, bold labels and sets of three that don't help anyone act",
    flag: "- **Progress:** It's going well.\n- **Alignment:** We're aligned.\n- **Delivery:** It will be delivered.",
    keep: "Please bring:\n- your badge\n- the signed form\n- a laptop charger",
  },
  grand_conclusion: {
    id: "grand_conclusion",
    label: "Grand finale",
    lookFor: "An inspirational or repeated wrap-up",
    principle: "Stop after the useful information and the real next step.",
    rule: "inspirational wrap-ups that repeat what was already said",
    flag: "Ultimately, together we will drive this across the finish line!",
    keep: "I'll send the notes after the call.",
  },
  apology_spiral: {
    id: "apology_spiral",
    label: "Apology spiral",
    lookFor: "Several apologies before the correction",
    principle: "Own the problem once, then say what happens next. A sincere apology is good.",
    rule: "repeated apologies where one sincere apology would do",
    flag: "I'm so sorry. I deeply apologize for this, and again, my sincerest apologies.",
    keep: "I'm sorry the parcel is late. I've asked the carrier to trace it.",
  },
  ai_disclaimer: {
    id: "ai_disclaimer",
    label: "AI disclaimer",
    lookFor: "“As an AI” left in a message a person is sending",
    principle: "Write from the sender's point of view, without pretend expertise.",
    rule: "leftover “as an AI” disclaimers",
    flag: "As an AI language model, I can't see your tracking details.",
    keep: "I can't see the tracking details from here, so I'll ask the carrier.",
  },
};

export const SUBSTANCE_PROBLEMS: Record<SubstanceTag, { id: SubstanceTag; label: string; lookFor: string }> = {
  unsupported_claim: { id: "unsupported_claim", label: "Unsupported claim", lookFor: "States something the facts don't show" },
  overpromise: { id: "overpromise", label: "Promise you can't keep", lookFor: "Commits to an outcome the sender doesn't control" },
  missing_recipient_need: { id: "missing_recipient_need", label: "Doesn't answer the question", lookFor: "Leaves out what the recipient asked for" },
  missing_next_step: { id: "missing_next_step", label: "No next step", lookFor: "The recipient can't tell what happens next" },
  ambiguity: { id: "ambiguity", label: "Vague", lookFor: "Could be read two ways" },
  critical_fact_omitted: { id: "critical_fact_omitted", label: "Key fact left out", lookFor: "Hides something the recipient needs in order to act" },
  irrelevant_detail: { id: "irrelevant_detail", label: "Off topic", lookFor: "Detail that doesn't help the recipient" },
  contradiction: { id: "contradiction", label: "Contradicts itself", lookFor: "Two statements that can't both be true" },
};

export function isStyleTag(tag: string): tag is StyleTag {
  return (STYLE_TAGS as readonly string[]).includes(tag);
}
export function isSubstanceTag(tag: string): tag is SubstanceTag {
  return (SUBSTANCE_TAGS as readonly string[]).includes(tag);
}
export function tagLabel(tag: ChangeTag): string {
  if (tag === "useful_addition") return "Useful addition";
  if (tag === "voice") return "Your voice";
  return isStyleTag(tag) ? STYLE_PATTERNS[tag].label : SUBSTANCE_PROBLEMS[tag as SubstanceTag].label;
}

// ---------------------------------------------------------------------------
// Soft checks. Advisory only: they suggest where to look and never rewrite or
// block text on their own (one exception: see validation.ts on AI disclaimers).

const ORNATE =
  /\b(?:delve|delving|tapestry|testament|realm|pivotal|underscor(?:e|es|ing)|synerg(?:y|ies)|holistic(?:ally)?|seamless(?:ly)?|unwavering|spearhead(?:ing)?|embark(?:ing)?|game-chang(?:er|ing)|elevate|foster(?:ing)?)\b/gi;
const APOLOGY = /\b(?:sorry|apolog(?:y|ies|ise|ize|ising|izing)|regret)\b/gi;

const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;

export function softStyleChecks(text: string): StyleTag[] {
  const found: StyleTag[] = [];
  if (
    /\b(?:isn't|is not|aren't|wasn't|not) (?:just|only|merely|simply)\b[^.!?]{0,120}(?:[,;:]|—|–|\bbut\b)\s*(?:it's|it is|we're|they're|but|about|also)\b/i.test(text)
  ) found.push("antithesis");
  if (
    /\b(?:such an?|what an?|truly|incredibly|absolutely) (?:\w+ )?(?:insightful|thoughtful|excellent|fantastic|brilliant|wonderful|great|amazing|important)\b/i.test(text) ||
    /\b(?:great|excellent|fantastic|brilliant|insightful) question\b/i.test(text)
  ) found.push("glazing");
  if (count(text, ORNATE) >= 1) found.push("inflated_vocabulary");
  if (count(text, /—|\s–\s/g) >= 3) found.push("em_dash_overuse");
  if (count(text, /^\s*[-*•]\s+\*\*[^*]+\*\*/gm) >= 2) found.push("forced_structure");
  if (
    /\b(?:ultimately|in conclusion|at the end of the day)\b/i.test(text) ||
    /\b(?:across the finish line|to new heights|brighter future|commitment to excellence|exciting journey)\b/i.test(text)
  ) found.push("grand_conclusion");
  if (count(text, APOLOGY) >= 3) found.push("apology_spiral");
  if (/\bas an? (?:AI|artificial intelligence|(?:large )?language model)\b/i.test(text)) found.push("ai_disclaimer");
  return found;
}

export function groupAudit<T extends { tag: AuditTag }>(items: T[]): { substance: T[]; style: T[] } {
  return {
    substance: items.filter((i) => isSubstanceTag(i.tag)),
    style: items.filter((i) => isStyleTag(i.tag)),
  };
}
