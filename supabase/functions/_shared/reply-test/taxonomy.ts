// The eight habits the Reply Test pokes fun at. Teaching labels, not a detector:
// people write like this too, so never derive an "AI-written" score from them.
import type { StyleTag } from "./contract.ts";

export const STYLE_PATTERNS: Record<StyleTag, { label: string; example: string; fix: string }> = {
  antithesis: {
    label: "Not X, but Y",
    example: "“It's not just a report, it's a story.”",
    fix: "Say the Y. Nobody was arguing for X.",
  },
  glazing: {
    label: "Glazing",
    example: "“What an insightful question!”",
    fix: "Thank people for things they did. Asking isn't one of them.",
  },
  inflated_vocabulary: {
    label: "Delve-speak",
    example: "“Let's delve into this pivotal landscape.”",
    fix: "If you wouldn't say it out loud, don't type it.",
  },
  em_dash_overuse: {
    label: "Em dash drama",
    example: "“The plan — our plan — is ready.”",
    fix: "Most of them can be a comma or a full stop. Skip the drum roll.",
  },
  forced_structure: {
    label: "Rule of three",
    example: "“Bold. Brave. Bulleted.”",
    fix: "Use a list when there's something to scan. Two points can stay two.",
  },
  grand_conclusion: {
    label: "Grand finale",
    example: "“Ultimately, together we rise.”",
    fix: "Stop at the last useful sentence.",
  },
  apology_spiral: {
    label: "Apology spiral",
    example: "“So sorry. Truly sorry. Again, sorry.”",
    fix: "Say it once and mean it. Then say what happens next.",
  },
  ai_disclaimer: {
    label: "“As an AI”",
    example: "“As an AI, I can't access your calendar, but…”",
    fix: "Read what's around the draft before you paste it.",
  },
};

// Used by tests and by the check on model output. Advisory: these find text worth a look.
const ORNATE =
  /\b(?:delv(?:e|ing)|tapestry|testament|realm|landscape|pivotal|underscor(?:e|es|ing)|synerg(?:y|ies)|holistic(?:ally)?|seamless(?:ly)?|unwavering|embark(?:ing)?|game-chang(?:er|ing)|reimagin(?:e|ed|ing))\b/i;
const DETECT: Record<StyleTag, (text: string) => boolean> = {
  antithesis: (t) =>
    /\b(?:isn't|aren't|wasn't|not|we're not|it's not) (?:(?:just|only|merely|simply) )?[^.!?]{0,80}?(?:[,;—–]|\bbut\b)\s*(?:it's|it is|we're|they're|but|about)\b/i.test(t) ||
    /\b(?:doesn't|don't|didn't) (?:just|only|merely|simply) [^.!?]{0,80}?[,;—–]\s*(?:it|we|they)\b/i.test(t),
  glazing: (t) =>
    /\b(?:great|excellent|fantastic|brilliant|insightful|thoughtful|customer-focused) question\b/i.test(t) ||
    /\b(?:so lucky to have|extraordinary patience|inspire us|for being so|for staying so)\b/i.test(t) ||
    /\bwhat an? (?:\w+[, ]+){0,2}(?:moment|opportunity|question|milestone)\b/i.test(t),
  inflated_vocabulary: (t) => ORNATE.test(t),
  em_dash_overuse: (t) => /—/.test(t),
  forced_structure: (t) => /\b[\w']+(?: [\w']+){0,2}, (?:a |the )?[\w']+(?: [\w']+){0,2},? and (?:a |the )?[\w']+/i.test(t),
  grand_conclusion: (t) =>
    /\b(?:ultimately|in conclusion|at the end of the day|here's to|onward|journey together|soar)\b/i.test(t),
  apology_spiral: (t) => (t.match(/\b(?:sorry|apolog\w+)\b/gi) ?? []).length >= 3,
  ai_disclaimer: (t) => /\bas an? (?:AI|(?:large )?language model)\b/i.test(t),
};
export const hasPattern = (tag: StyleTag, text: string): boolean => DETECT[tag](text);
