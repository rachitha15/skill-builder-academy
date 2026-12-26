# The Reply Test: how it works and how to run it

A short exercise at `/reply-test`. A learner sees an email AI wrote, taps the line that could get them into trouble, fixes the brief, sees what changes, and leaves with a prompt they can copy. Everything after that is optional.

**Status: private preview.** The exercise runs entirely in the browser, from hand-written examples. The optional AI step in "Train your AI Intern" is written and tested against a fake provider only. It has never called a real model, and it is off.

`01-PRD.md`, `02-TECH-SPEC.md` and `START-HERE.md` describe version 1. Version 2 replaced the role picker, the second required round, the 750-word playbook and the live scenario generator.

## Run it

```bash
npm ci
npm run dev
```

Open `http://localhost:8080/reply-test`. To try it on a phone, use the network address that Vite prints. No environment variables are needed.

## Test it

```bash
npm test
```

```bash
npm run build
npx vite preview --port 4173
```

With that running, in a second terminal:

```bash
BASE_URL=http://localhost:4173 node scripts/reply-test-e2e.mjs
```

The browser script needs Playwright, which is not a project dependency. Set `SHOT_DIR` to a folder to save screenshots. On a machine without IPv6, add `--host 127.0.0.1` to the preview command and use that address. `node scripts/launch-mode-e2e.mjs` builds and checks launch mode, full mode and the AI step's failures.

The edge function needs Deno:

```bash
cd supabase/functions/reply-test && deno check index.ts
```

## What a visitor sees

| Screen | What happens |
|---|---|
| 1. Would you send this email? | A manager's message, the facts, and a draft with no marks on it. One tap on a line, "I'm not sure" or "Skip" reveals the false promise and labels the clichés. |
| 2. What do you actually need from your manager? | Four goals. Each has its own feedback and fills in the five-part brief differently. |
| 3. The result | Before and after, with simulated replies, and who did what: you, the AI, the manager. |
| 4. Your email prompt | Editable, with one tap to copy. The test ends here. |
| Train your AI Intern (optional) | Preferences, disliked phrases, own rules and up to two samples become standing instructions of at most 1,500 characters. |
| Would you send this one? (optional) | A second unmarked draft from another job. 13 to choose from. |
| Use it on your real email (optional) | How to set it up in ChatGPT or Claude. |

A link on the first two screens goes straight to the prompt. Back, Forward and refresh work at every step. Taps are kept in `sessionStorage` under `untutorial-reply-test`, for that tab only, for up to 12 hours. Typed text is kept in memory only, so a refresh clears it. The course keys in `localStorage` are never read or written.

The page is `noindex`. The build writes `dist/reply-test/index.html` so link previews show this page's own title and description.

## Where things are

| Path | Contents |
|---|---|
| `src/pages/ReplyTest.tsx` | The page |
| `src/features/reply-test/` | Screens, state machine, history, analytics, page metadata |
| `supabase/functions/_shared/reply-test/challenge.ts` | The main situation, every branch, the prompt card |
| `supabase/functions/_shared/reply-test/checks.ts` | The 13 optional situations |
| `supabase/functions/_shared/reply-test/style.ts` | Builds instructions and samples from templates, and checks model output |
| `supabase/functions/_shared/reply-test/taxonomy.ts` | The eight AI writing habits |
| `supabase/functions/reply-test/` | Edge function entry point (`/style`) |
| `supabase/migrations/20261225_create_reply_test_limits.sql` | Call counters for the AI step |
| `src/test/reply-test/`, `scripts/reply-test-e2e.mjs` | Tests |

Prompt version: `style-v2`. Change it whenever the prompt in `prompts.ts` changes.

## The optional AI step

Without it, "Train your AI Intern" builds everything in the browser and says so. With it, someone who pastes a sample can also press **Send to Groq and personalize**. The button and the text above it name the provider. Nothing is sent before that press.

One press makes at most one model call, with no retry. The model returns style rules and a sample reply. The standing instructions are always assembled by our own code, so the model can't remove the rule against sending without approval.

The browser shows the option only if `VITE_REPLY_TEST_STYLE_PROVIDER` is `groq` or `anthropic` at build time. The server calls a model only if **all** of these are set and valid:

| Secret | Meaning |
|---|---|
| `REPLY_TEST_MODE` | `live` |
| `REPLY_TEST_PROVIDER` | `groq` or `anthropic`. Must match the browser's setting, or the server refuses. |
| `REPLY_TEST_MODEL` | Defaults to `openai/gpt-oss-20b` for Groq. Required for Anthropic. |
| `REPLY_TEST_API_KEY` | A dedicated personal key. The courses' `ANTHROPIC_API_KEY` is deliberately not used. |
| `REPLY_TEST_HASH_SECRET` | At least 32 random characters |
| `REPLY_TEST_DAILY_LIVE_CALLS` | Total model calls per UTC day |

Optional, with defaults: `REPLY_TEST_SESSION_MAX_LIVE_CALLS` (3), `REPLY_TEST_IP_HOURLY_LIVE_CALLS` (10), `REPLY_TEST_MODEL_TIMEOUT_MS` (12000), `REPLY_TEST_MAX_OUTPUT_TOKENS` (1200), `REPLY_TEST_EFFORT` (`low`; `none` leaves it out), `REPLY_TEST_ALLOWED_ORIGINS` (exact extra origins, comma separated, for a preview site).

Set these with `supabase secrets set`. Never put them in `.env`: that file is committed, and `VITE_` values ship to the browser.

### Turning it on for a private pilot

1. Read Groq's current [rate limits](https://console.groq.com/docs/rate-limits) and data retention terms. Neither could be opened from the build environment, and search results disagreed about the free limits. Set the daily cap below the real free limit.
2. Apply the migration, set the secrets, and deploy with `supabase functions deploy reply-test`. Merging this branch does none of these.
3. Add the preview site to `REPLY_TEST_ALLOWED_ORIGINS`, and build it with `VITE_REPLY_TEST_STYLE_PROVIDER=groq`.
4. Try at least ten invented samples and read every result. Check that nothing from a sample is repeated and no fact is made up.
5. Watch the logs for `invalid_output`, `model_truncated` and `model_timeout`.

### Limits and failures

Each call first reserves a slot in Postgres against three limits at once: per day, per visit and per address per hour. If the database can't answer, no call is made. The daily limit is the real protection: visit IDs and forwarded addresses can be faked, so the other two only slow abuse down.

If the key is missing, a limit is reached, or the model times out, fails, returns broken JSON or fails the checks below, the page says so and keeps the version built in the browser.

Every sample reply is checked in the server and again in the browser. The checks reject new times or numbers, promises for Finance, invented actions, links, and names or five-word runs copied from the learner's sample. They catch only some invented facts, people and times: “the difference is small” or “Priya in Finance is looking into it” would pass. So read real results before you turn this on for anyone else.

## Privacy

- The exercise makes no request of its own. The site's existing Vercel page-view script and Google Fonts load here as on every other page.
- Untutorial never connects to anyone's email. The setup guide points people to their own AI account.
- Typed text is never stored, logged or sent to analytics. It leaves the browser only through the AI step above.
- Exercise analytics are off. If `VITE_REPLY_TEST_ANALYTICS=true`, named events carry fixed labels through the existing Vercel Analytics package, with no ID and no text. Update the privacy notice first.
- Server logs hold operation, outcome, versions, token counts and a coarse duration. Counters hold a daily-changing keyed hash of the address. Counters more than 2 days old are deleted the next time a call is reserved.
- The function skips Supabase's JWT check, like the others here, because there is no login.
