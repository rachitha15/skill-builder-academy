// Reply Test data contract (schema version 1).
//
// Everything in this folder is runtime-neutral: the browser bundle, Vitest and the
// Supabase edge function (Deno) all import the same files. Keep it free of React,
// Deno and Node APIs, and use explicit ".ts" extensions so Deno can resolve it.
import { z } from "zod";

export const SCHEMA_VERSION = 1 as const;

export const ROLE_IDS = [
  "general",
  "operations",
  "customer_support",
  "marketing_sales",
  "finance",
  "engineering_it",
  "people_hr",
] as const;
export const SCENARIO_TYPES = [
  "manager_update",
  "customer_followup",
  "cross_team_handoff",
  "request_for_help",
] as const;
export const TONE_IDS = ["direct_professional", "warm_conversational", "formal_precise"] as const;
export const DECISION_IDS = ["a", "b", "unsure"] as const;
export const MODES = ["live", "curated"] as const;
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
export const SUBSTANCE_TAGS = [
  "unsupported_claim",
  "overpromise",
  "missing_recipient_need",
  "missing_next_step",
  "ambiguity",
  "critical_fact_omitted",
  "irrelevant_detail",
  "contradiction",
] as const;
export const AUDIT_TAGS = [...SUBSTANCE_TAGS, ...STYLE_TAGS] as const;
export const CHANGE_TAGS = [...AUDIT_TAGS, "useful_addition", "voice"] as const;

export type RoleId = (typeof ROLE_IDS)[number];
export type ScenarioType = (typeof SCENARIO_TYPES)[number];
export type ToneId = (typeof TONE_IDS)[number];
export type DecisionId = (typeof DECISION_IDS)[number];
export type Mode = (typeof MODES)[number];
export type FactKind = (typeof FACT_KINDS)[number];
export type StyleTag = (typeof STYLE_TAGS)[number];
export type SubstanceTag = (typeof SUBSTANCE_TAGS)[number];
export type AuditTag = StyleTag | SubstanceTag;
export type ChangeTag = AuditTag | "useful_addition" | "voice";
export type RoundNumber = 1 | 2;

export const UNSURE_LABEL = "I'm not sure";

export interface Fact {
  id: string;
  kind: FactKind;
  text: string;
}
export interface Scenario {
  scenarioId: string;
  roleId: RoleId;
  scenarioType: ScenarioType;
  roundNumber: RoundNumber;
  recipient: string;
  title: string;
  incoming: string;
  facts: Fact[];
}
export interface AuditItem {
  id: string;
  tag: AuditTag;
  /** Exact substring of the baseline. Null only for an omission. */
  quote: string | null;
  explanation: string;
  factIds: string[];
}
export interface DecisionOption {
  id: DecisionId;
  label: string;
  tradeoff: string;
  strategy: string;
  allowedFactIds: string[];
}
export interface RoundContent {
  scenario: Scenario;
  baseline: string;
  audit: AuditItem[];
  aiInsight: string;
  decisionQuestion: string;
  options: [DecisionOption, DecisionOption, DecisionOption];
}
export interface RoundRequest {
  exerciseId: string;
  roleId: RoleId;
  roundNumber: RoundNumber;
  previousRoundToken?: string;
  requestId: string;
}
export interface RoundResponse {
  schemaVersion: 1;
  mode: Mode;
  round: RoundContent;
  roundToken: string;
  expiresAt: string;
}
export interface ReplyRequest {
  exerciseId: string;
  roundToken: string;
  decisionId: DecisionId;
  toneId: ToneId;
  preferProse: boolean;
  requestId: string;
}
export interface EditExplanation {
  before: string | null;
  after: string | null;
  why: string;
  tag: ChangeTag;
}
export interface ReplyContent {
  improvedReply: string;
  aiContribution: string;
  humanDecision: string;
  changes: EditExplanation[];
  factIdsUsed: string[];
  remainingAssumptions: string[];
  alternativeNote: string;
  transferLesson: string;
}
export interface ReplyResponse {
  schemaVersion: 1;
  mode: Mode;
  reply: ReplyContent;
}
export const ERROR_CODES = [
  "INVALID_INPUT",
  "EXPIRED_ROUND",
  "RATE_LIMITED",
  "TEMPORARY_UNAVAILABLE",
  "INTERNAL_ERROR",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
export interface SafeError {
  code: ErrorCode;
  message: string;
  retryAfterSeconds?: number;
}

export const LIMITS = {
  /** Whole request body, envelope included. */
  bodyBytes: 24 * 1024,
  /** Request fields other than the envelope. */
  nonEnvelopeBytes: 3 * 1024,
  tokenChars: 21_000,
  recipient: 60,
  title: 80,
  incoming: 350,
  fact: 180,
  quote: 240,
  explanation: 200,
  optionLabel: 64,
  tradeoff: 150,
  strategy: 220,
  baselineChars: 1_600,
  baselineWords: [60, 180] as const,
  replyChars: 1_000,
  replyWords: [15, 120] as const,
  insight: 320,
  question: 180,
  why: 160,
  sentence: 280,
} as const;

// ---------------------------------------------------------------------------
// Schemas. The interfaces above are the public types: the app compiles with
// `strict: false`, where z.infer would make every field optional.

const text = (max: number) => z.string().trim().min(1).max(max);
const factId = z.string().regex(/^f[1-9]$/);
const uuid = z.string().uuid();
const requestId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const token = z
  .string()
  .max(LIMITS.tokenChars)
  .regex(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);

export const factSchema = z
  .object({ id: factId, kind: z.enum(FACT_KINDS), text: text(LIMITS.fact) })
  .strict();

export const scenarioSchema = z
  .object({
    scenarioId: z.string().regex(/^[a-z0-9-]{3,80}$/),
    roleId: z.enum(ROLE_IDS),
    scenarioType: z.enum(SCENARIO_TYPES),
    roundNumber: z.union([z.literal(1), z.literal(2)]),
    recipient: text(LIMITS.recipient),
    title: text(LIMITS.title),
    incoming: text(LIMITS.incoming),
    facts: z.array(factSchema).min(3).max(5),
  })
  .strict();

export const auditItemSchema = z
  .object({
    id: z.string().regex(/^a[1-9]$/),
    tag: z.enum(AUDIT_TAGS),
    quote: z.string().min(1).max(LIMITS.quote).nullable(),
    explanation: text(LIMITS.explanation),
    factIds: z.array(factId).max(5),
  })
  .strict();

const optionSchema = (id: DecisionId) =>
  z
    .object({
      id: z.literal(id),
      label: id === "unsure" ? z.literal(UNSURE_LABEL) : text(LIMITS.optionLabel),
      tradeoff: text(LIMITS.tradeoff),
      strategy: text(LIMITS.strategy),
      allowedFactIds: z.array(factId).min(1).max(5),
    })
    .strict();

export const roundContentSchema = z
  .object({
    scenario: scenarioSchema,
    baseline: text(LIMITS.baselineChars),
    audit: z.array(auditItemSchema).min(2).max(8),
    aiInsight: text(LIMITS.insight),
    decisionQuestion: text(LIMITS.question),
    options: z.tuple([optionSchema("a"), optionSchema("b"), optionSchema("unsure")]),
  })
  .strict();

export const editSchema = z
  .object({
    before: z.string().min(1).max(LIMITS.quote).nullable(),
    after: z.string().min(1).max(LIMITS.quote).nullable(),
    why: text(LIMITS.why),
    tag: z.enum(CHANGE_TAGS),
  })
  .strict();

export const replyContentSchema = z
  .object({
    improvedReply: text(LIMITS.replyChars),
    aiContribution: text(LIMITS.sentence),
    humanDecision: text(LIMITS.sentence),
    changes: z.array(editSchema).min(2).max(4),
    factIdsUsed: z.array(factId).min(1).max(5),
    remainingAssumptions: z.array(text(LIMITS.sentence)).max(3),
    alternativeNote: text(LIMITS.sentence),
    transferLesson: text(LIMITS.sentence),
  })
  .strict();

export const roundRequestSchema = z
  .object({
    exerciseId: uuid,
    roleId: z.enum(ROLE_IDS),
    roundNumber: z.union([z.literal(1), z.literal(2)]),
    previousRoundToken: token.optional(),
    requestId,
  })
  .strict()
  .refine((r) => (r.roundNumber === 2) === (r.previousRoundToken !== undefined), {
    message: "previousRoundToken is required for round 2 only",
  });

export const replyRequestSchema = z
  .object({
    exerciseId: uuid,
    roundToken: token,
    decisionId: z.enum(DECISION_IDS),
    toneId: z.enum(TONE_IDS),
    preferProse: z.boolean(),
    requestId,
  })
  .strict();

export const roundResponseSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    mode: z.enum(MODES),
    round: roundContentSchema,
    roundToken: token,
    expiresAt: z.string().datetime(),
  })
  .strict();

export const replyResponseSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    mode: z.enum(MODES),
    reply: replyContentSchema,
  })
  .strict();

export const safeErrorSchema = z
  .object({
    code: z.enum(ERROR_CODES),
    message: text(300),
    retryAfterSeconds: z.number().int().positive().max(86_400).optional(),
  })
  .strict();
