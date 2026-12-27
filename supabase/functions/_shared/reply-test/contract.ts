// Reply Test data contract (version 3).
//
// Everything in this folder is runtime-neutral: the browser bundle, Vitest and the
// Supabase edge function (Deno) all import the same files. Keep it free of React,
// Deno and Node APIs, and use explicit ".ts" extensions so Deno can resolve it.
import { z } from "zod";

/** In the order they are shown and applied. */
export const PREFERENCES = ["status", "short", "plain", "formal"] as const;
export type Preference = (typeof PREFERENCES)[number];
export const MAX_PREFERENCES = 2;

/** One key per possible set of choices, always in the order above: "status+short". */
export type Combination = "none" | Preference | "status+short" | "status+plain" | "status+formal" | "short+plain" | "short+formal" | "plain+formal";
export const COMBINATIONS: readonly Combination[] = [
  "none", "status", "short", "plain", "formal",
  "status+short", "status+plain", "status+formal", "short+plain", "short+formal", "plain+formal",
];
export const inOrder = (chosen: readonly Preference[]): Preference[] => PREFERENCES.filter((p) => chosen.includes(p));
export const combinationOf = (chosen: readonly Preference[]): Combination => (inOrder(chosen).join("+") || "none") as Combination;

export const PROVIDERS = ["groq", "anthropic"] as const;
export type Provider = (typeof PROVIDERS)[number];
/** Shown to the learner before anything is sent. */
export const PROVIDER_NAMES: Record<Provider, string> = { groq: "Groq", anthropic: "Anthropic" };

// ---------------------------------------------------------------------------
// The one optional server request. It carries choices only, never text.

export const LIMITS = { draft: 1_200, bodyBytes: 1024 } as const;

export interface DraftRequest {
  sessionId: string;
  /** The provider the learner was shown and agreed to. The server refuses any other. */
  provider: Provider;
  preferences: Preference[];
}
export const draftRequestSchema = z
  .object({
    sessionId: z.string().uuid(),
    provider: z.enum(PROVIDERS),
    preferences: z.array(z.enum(PREFERENCES)).min(1).max(MAX_PREFERENCES).refine((p) => new Set(p).size === p.length),
  })
  .strict();

/** The same task, facts and model twice. Only the instructions differ. */
export interface DraftPair {
  without: string;
  with: string;
}
export interface DraftResponse extends DraftPair {
  provider: Provider;
}
export const draftResponseSchema = z
  .object({
    provider: z.enum(PROVIDERS),
    without: z.string().min(1).max(LIMITS.draft),
    with: z.string().min(1).max(LIMITS.draft),
  })
  .strict();

export const ERROR_CODES = ["INVALID_INPUT", "RATE_LIMITED", "TEMPORARY_UNAVAILABLE", "INTERNAL_ERROR"] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
