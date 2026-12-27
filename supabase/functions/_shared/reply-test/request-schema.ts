// What the server accepts. Not imported by the browser, which would otherwise download
// a validation library it doesn't need.
import { z } from "zod";
import { MAX_PREFERENCES, PREFERENCES, PROVIDERS } from "./contract.ts";

export const draftRequestSchema = z
  .object({
    sessionId: z.string().uuid(),
    provider: z.enum(PROVIDERS),
    preferences: z.array(z.enum(PREFERENCES)).min(1).max(MAX_PREFERENCES).refine((p) => new Set(p).size === p.length),
  })
  .strict();
