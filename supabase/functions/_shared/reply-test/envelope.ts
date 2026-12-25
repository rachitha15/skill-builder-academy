// Signed, stateless scenario envelope. It is signed, not encrypted, so it must only
// ever hold synthetic content. Uses WebCrypto: the same code runs in Deno and Node.
import { z } from "zod";
import type { Mode, RoleId, RoundContent, RoundNumber, ScenarioType } from "./contract.ts";
import { LIMITS, MODES, ROLE_IDS, SCENARIO_TYPES, roundContentSchema } from "./contract.ts";

export const ENVELOPE_TTL_SECONDS = 60 * 60;

export interface EnvelopePayload {
  v: 1;
  exerciseId: string;
  roleId: RoleId;
  scenarioType: ScenarioType;
  roundNumber: RoundNumber;
  templateId: string;
  templateVersion: 1;
  mode: Mode;
  /** Present for live rounds only. Curated rounds are rebuilt from the template. */
  round?: RoundContent;
  iat: number;
  exp: number;
}

const payloadSchema = z
  .object({
    v: z.literal(1),
    exerciseId: z.string().uuid(),
    roleId: z.enum(ROLE_IDS),
    scenarioType: z.enum(SCENARIO_TYPES),
    roundNumber: z.union([z.literal(1), z.literal(2)]),
    templateId: z.string().regex(/^[a-z0-9-]{3,80}$/),
    templateVersion: z.literal(1),
    mode: z.enum(MODES),
    round: roundContentSchema.optional(),
    iat: z.number().int(),
    exp: z.number().int(),
  })
  .strict();

export type EnvelopeFailure = "malformed" | "bad_signature" | "expired" | "wrong_exercise";
export type EnvelopeResult = { ok: true; payload: EnvelopePayload } | { ok: false; reason: EnvelopeFailure };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const hmac = { name: "HMAC", hash: "SHA-256" } as const;
const importKey = (secret: string, usage: "sign" | "verify") =>
  crypto.subtle.importKey("raw", encoder.encode(secret), hmac, false, [usage]);

/** Keyed hash, used for short-lived rate-limit buckets so raw addresses are never stored. */
export async function keyedHash(value: string, secret: string): Promise<string> {
  const mac = await crypto.subtle.sign("HMAC", await importKey(secret, "sign"), encoder.encode(`bucket:${value}`));
  return toBase64Url(new Uint8Array(mac)).slice(0, 32);
}

export async function signEnvelope(payload: EnvelopePayload, secret: string): Promise<string> {
  const body = `v1.${toBase64Url(encoder.encode(JSON.stringify(payload)))}`;
  const mac = await crypto.subtle.sign("HMAC", await importKey(secret, "sign"), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(mac))}`;
}

export async function verifyEnvelope(token: string, secret: string, exerciseId: string, nowSeconds: number): Promise<EnvelopeResult> {
  if (token.length > LIMITS.tokenChars) return { ok: false, reason: "malformed" };
  const match = /^(v1\.([A-Za-z0-9_-]+))\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return { ok: false, reason: "malformed" };
  try {
    // subtle.verify compares in constant time. Nothing is parsed before it passes.
    const valid = await crypto.subtle.verify("HMAC", await importKey(secret, "verify"), fromBase64Url(match[3]), encoder.encode(match[1]));
    if (!valid) return { ok: false, reason: "bad_signature" };
    const parsed = payloadSchema.safeParse(JSON.parse(decoder.decode(fromBase64Url(match[2]))));
    if (!parsed.success) return { ok: false, reason: "malformed" };
    const payload = parsed.data as EnvelopePayload;
    if (payload.exp <= nowSeconds) return { ok: false, reason: "expired" };
    if (payload.exerciseId !== exerciseId) return { ok: false, reason: "wrong_exercise" };
    return { ok: true, payload };
  } catch {
    return { ok: false, reason: "malformed" };
  }
}
