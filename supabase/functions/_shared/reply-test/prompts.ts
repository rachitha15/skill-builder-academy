// The prompts for the optional live comparison. Bump the version whenever they change.
//
// Both drafts get the same task text from the same model. Only the instructions differ,
// and they are the exact lines saved to the learner's card.
import type { Preference } from "./contract.ts";
import { inOrder } from "./contract.ts";
import { GUARDRAILS, PREFERENCE_TEXT } from "./card.ts";
import { LAPTOPS } from "./tasks.ts";

export const PROMPT_VERSION = "drafts-v3";

const BASE = `You write one work email for the user. Return JSON with one field, "email": plain text with a greeting, the body and a sign-off without a name. No lists, links, markdown or placeholders.

${GUARDRAILS.join("\n")}
State every fact you are given. Write numbers as digits and keep days and times exactly as given. You can't ask questions here, so work with what you have.`;

export const systemPrompt = (chosen: readonly Preference[]): string =>
  chosen.length ? `${BASE}\n\nThe user's saved preferences. Follow them:\n${inOrder(chosen).map((p) => `- ${PREFERENCE_TEXT[p].instruction}`).join("\n")}` : BASE;

export const userPrompt = (): string => JSON.stringify({ to: LAPTOPS.recipient, situation: LAPTOPS.situation, goal: LAPTOPS.goal, facts: LAPTOPS.facts });

// Every property is required and nothing extra is allowed, which strict modes need.
export const OUTPUT_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: { email: { type: "string" } },
  required: ["email"],
  additionalProperties: false,
};
