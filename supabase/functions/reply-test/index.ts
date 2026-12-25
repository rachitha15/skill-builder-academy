// POST /functions/v1/reply-test/round and /functions/v1/reply-test/reply
//
// Serves curated content unless every live setting is present and valid.
// See docs/reply-test/README.md for configuration.
import { readConfig } from "../_shared/reply-test/config.ts";
import { createHandler } from "../_shared/reply-test/handler.ts";
import { createSupabaseLimiter } from "../_shared/reply-test/limiter.ts";
import { createAnthropicAdapter } from "../_shared/reply-test/model-adapter.ts";

const config = readConfig((name) => Deno.env.get(name));
const { live } = config;

Deno.serve(
  createHandler({
    config,
    adapter: live ? createAnthropicAdapter({ apiKey: live.apiKey, model: live.model, effort: live.effort }) : null,
    limiter: live ? createSupabaseLimiter(live) : null,
    now: () => Date.now(),
    newId: () => crypto.randomUUID(),
    log: (entry) => console.log(JSON.stringify({ service: "reply-test", ...entry })),
  }),
);
