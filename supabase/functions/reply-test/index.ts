// POST /functions/v1/reply-test/drafts
//
// The only server part of the Reply Test, and optional. It refuses every request
// unless each live setting is present and valid. See docs/reply-test/README.md.
import { readConfig } from "../_shared/reply-test/config.ts";
import { createHandler } from "../_shared/reply-test/handler.ts";
import { createSupabaseLimiter } from "../_shared/reply-test/limiter.ts";
import { createAdapter } from "../_shared/reply-test/model-adapter.ts";

const config = readConfig((name) => Deno.env.get(name));
const { live } = config;
if (!live && Deno.env.get("REPLY_TEST_MODE") === "live") {
  console.warn(JSON.stringify({ service: "reply-test", op: "startup", outcome: "live_blocked", settings: config.liveBlockedBy }));
}

Deno.serve(
  createHandler({
    config,
    adapter: live ? createAdapter(live.provider, live) : null,
    limiter: live ? createSupabaseLimiter(live) : null,
    now: () => Date.now(),
    log: (entry) => console.log(JSON.stringify({ service: "reply-test", ...entry })),
  }),
);
