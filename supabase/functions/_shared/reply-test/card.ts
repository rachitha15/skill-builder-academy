// The instruction card the learner takes away, and the words for each choice.
import type { Preference } from "./contract.ts";
import { inOrder } from "./contract.ts";

export interface PreferenceText {
  /** The button. */
  label: string;
  /** The intern repeating it back: "Got it: status first, fewer words." */
  noted: string;
  /** The line saved to the card, and sent to a model in the optional live step. */
  instruction: string;
}
export const PREFERENCE_TEXT: Record<Preference, PreferenceText> = {
  status: {
    label: "Lead with the actual status",
    noted: "status first",
    instruction: "Lead with the actual status, problem or request. Put it in the first sentence.",
  },
  short: {
    label: "Make it shorter",
    noted: "fewer words",
    instruction: "Keep it short. Cut long warm-ups and repetition, but keep every fact the reader needs.",
  },
  plain: {
    label: "Sound less corporate",
    noted: "everyday words",
    instruction: "Use plain, everyday words. No corporate phrases, no “not just X, but Y”, no big closing line.",
  },
  formal: {
    label: "Keep it professional",
    noted: "a professional tone",
    instruction: "Keep a polished, professional tone: full sentences, a formal greeting and sign-off. Polite, not padded.",
  },
};
export const AS_IS_TEXT: PreferenceText = {
  label: "I’m happy with this version",
  noted: "",
  instruction: "I like your usual polished, professional style. Keep it.",
};

export const GUARDRAILS = [
  "Use only the facts I give you. Never invent facts, dates, reasons or promises.",
  "Keep my meaning, and how sure I am. Don’t turn “not yet” into “soon”.",
  "If something that would change the email is missing, ask me before you write.",
  "If the reader needs to do something, make it clear. If not, don’t add a request.",
];

export const BRIEF_FIELDS = [
  "To: who it’s for, and how I know them",
  "Goal: what I want to happen",
  "Facts: what’s true, with dates and numbers",
  "Limits: what I can’t say or promise",
  "Tone: only if it’s different from usual",
];

export interface CardSection {
  title: string;
  lines: string[];
}
/** `keepStyle` is for someone who was happy with the polished draft. */
export function cardSections(chosen: readonly Preference[], keepStyle: boolean): CardSection[] {
  const preferences = inOrder(chosen).map((p) => PREFERENCE_TEXT[p].instruction);
  return [
    { title: "How I like my emails", lines: keepStyle ? [AS_IS_TEXT.instruction, ...preferences] : preferences },
    { title: "Rules for every email", lines: GUARDRAILS },
    { title: "What I’ll tell you for each email", lines: BRIEF_FIELDS },
  ];
}

/** Plain text, short enough for the 1,500 characters a free ChatGPT account can save. */
export function buildCard(chosen: readonly Preference[], keepStyle = chosen.length === 0): string {
  const sections = cardSections(chosen, keepStyle).map(({ title, lines }) => `${title.toUpperCase()}\n${lines.map((l) => `- ${l}`).join("\n")}`);
  return ["When I ask you to write or edit a work email, follow this card. Ignore it for anything else.", ...sections, "Give me a draft to review. I decide what gets sent."].join("\n\n");
}
