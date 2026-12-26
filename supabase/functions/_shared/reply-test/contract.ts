// Reply Test data contract (version 2).
//
// Everything in this folder is runtime-neutral: the browser bundle, Vitest and the
// Supabase edge function (Deno) all import the same files. Keep it free of React,
// Deno and Node APIs, and use explicit ".ts" extensions so Deno can resolve it.
import { z } from "zod";

export const ROLE_IDS = [
  "general",
  "operations",
  "customer_support",
  "marketing_sales",
  "finance",
  "engineering_it",
  "people_hr",
] as const;
export const GOAL_IDS = ["acknowledge", "decide", "ask", "unsure"] as const;
export const FACT_KINDS = ["known", "unknown", "permitted_action"] as const;
export const STYLE_TAGS = [
  "antithesis",
  "glazing",
  "inflated_vocabulary",
  "em_dash_overuse",
  "forced_structure",
  "grand_conclusion",
  "apology_spiral",
  "ai_disclaimer",
] as const;
export const PROVIDERS = ["groq", "anthropic"] as const;

export type RoleId = (typeof ROLE_IDS)[number];
export type GoalId = (typeof GOAL_IDS)[number];
export type FactKind = (typeof FACT_KINDS)[number];
export type StyleTag = (typeof STYLE_TAGS)[number];
export type Provider = (typeof PROVIDERS)[number];

/** Shown to the learner before anything is sent. */
export const PROVIDER_NAMES: Record<Provider, string> = { groq: "Groq", anthropic: "Anthropic" };

export interface Fact {
  kind: FactKind;
  text: string;
}
export interface DraftLine {
  id: string;
  /** Bold lead-in of a bullet, without the colon. */
  label?: string;
  text: string;
  /** risk: could cause real trouble. fine: true or harmless. slop: only style. */
  kind: "risk" | "fine" | "slop";
  patterns: StyleTag[];
  /** Shown beside the line once the learner has answered. */
  note?: string;
  /** For someone who picked this line, when the usual words for its kind don't fit. */
  ifPicked?: { heading: string; body: string };
}
/** The unmarked email, plus everything needed to explain it afterwards. */
export interface Draft {
  /** What the assistant said around the email, where the tone of an AI tool usually shows. */
  aside?: { text: string; patterns: StyleTag[]; note: string };
  greeting: string;
  lines: DraftLine[];
  signoff: string;
  risk: {
    /** "You caught the risky promise yourself." */
    noun: "promise" | "claim";
    explanation: string;
  };
}
export interface Situation {
  id: string;
  roleId: RoleId;
  from: string;
  incoming: string;
  facts: Fact[];
  draft: Draft;
}

// ---------------------------------------------------------------------------
// Style preferences, and the one optional server request.

export const GREETINGS = ["none", "hi", "hello", "dear"] as const;
export const SIGNOFFS = ["none", "thanks", "best", "regards"] as const;
export type Greeting = (typeof GREETINGS)[number];
export type Signoff = (typeof SIGNOFFS)[number];

export interface StylePreferences {
  warmth: "direct" | "warm";
  formality: "casual" | "formal";
  length: "brief" | "detailed";
  greeting: Greeting;
  signoff: Signoff;
}
export interface StyleInput {
  /** The goal chosen in the challenge, so the sample answers the same question. */
  goal: GoalId;
  preferences: StylePreferences;
  /** Phrases the learner dislikes, as typed. */
  dislikes: string;
  /** The learner's own rules, as typed. */
  rules: string;
  /** Up to two short emails the learner wrote and cleaned. */
  samples: string[];
}
export interface StyleProfile {
  /** What was learned from a sample. Empty when there was none. */
  styleRules: string[];
  instructions: string;
  sampleReply: string;
}

export const STYLE_LIMITS = {
  dislikes: 120,
  rules: 240,
  sample: 900,
  samples: 2,
  styleRule: 120,
  styleRules: 5,
  sampleReply: 900,
  /** ChatGPT's custom instructions box holds 1,500 characters. */
  instructions: 1_500,
  bodyBytes: 8 * 1024,
} as const;

const typed = (max: number) => z.string().trim().max(max);

export const stylePreferencesSchema = z
  .object({
    warmth: z.enum(["direct", "warm"]),
    formality: z.enum(["casual", "formal"]),
    length: z.enum(["brief", "detailed"]),
    greeting: z.enum(GREETINGS),
    signoff: z.enum(SIGNOFFS),
  })
  .strict();

export interface StyleRequest extends StyleInput {
  sessionId: string;
  /** The provider the learner was shown and agreed to. The server refuses any other. */
  provider: Provider;
}
export const styleRequestSchema = z
  .object({
    sessionId: z.string().uuid(),
    provider: z.enum(PROVIDERS),
    goal: z.enum(GOAL_IDS),
    preferences: stylePreferencesSchema,
    dislikes: typed(STYLE_LIMITS.dislikes),
    rules: typed(STYLE_LIMITS.rules),
    samples: z.array(typed(STYLE_LIMITS.sample).min(1)).min(1).max(STYLE_LIMITS.samples),
  })
  .strict();

export interface StyleResponse extends StyleProfile {
  provider: Provider;
}
export const styleResponseSchema = z
  .object({
    provider: z.enum(PROVIDERS),
    styleRules: z.array(z.string().trim().min(1).max(STYLE_LIMITS.styleRule)).min(1).max(STYLE_LIMITS.styleRules),
    instructions: z.string().min(1).max(STYLE_LIMITS.instructions),
    sampleReply: z.string().min(1).max(STYLE_LIMITS.sampleReply),
  })
  .strict();

export const ERROR_CODES = ["INVALID_INPUT", "RATE_LIMITED", "TEMPORARY_UNAVAILABLE", "INTERNAL_ERROR"] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
