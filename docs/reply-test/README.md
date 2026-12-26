# The Reply Test: how it works and how to run it

A five-minute exercise at `/reply-test`. A learner reads a fictional work message, sees what an AI-style draft gets wrong, makes one decision, gets an improved reply and leaves with a writing playbook. A second situation is optional.

**Status: curated private preview.** Every example shown today is hand-written and labelled "Curated interactive example". Live generation is written and tested against a fake provider only. It has never called a real model, and it is off.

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

The browser script needs Playwright, which is not a project dependency. Set `SHOT_DIR` to a folder to save screenshots. On a machine without IPv6, add `--host 127.0.0.1` to the preview command and use that address.

The edge function needs Deno:

```bash
cd supabase/functions/reply-test && deno check index.ts
```

## What a visitor can do

| Step | What happens |
|---|---|
| Landing | Seven roles, General office preselected. One tap starts. |
| Situation | The message, the known and unknown facts, and an AI-style draft labelled "Illustrative AI-style draft (contains intentional weaknesses)". Two problems show first. "Reveal what's off" shows the rest, plus all eight writing habits. |
| Decision | Two real options and "I'm not sure", then an optional tone and list preference. |
| Reply | The improved reply, the first draft for comparison, what AI added, what the learner decided, and 2 to 4 explained edits. |
| Playbook | Copy or download `My-AI-Writing-Playbook.txt`. Built in the browser. |
| Second situation | A different kind of message for the same role, then an updated playbook. |

Back, Forward and refresh work at every step. Progress is kept in `sessionStorage` under `untutorial-reply-test`, for that tab only, for up to 12 hours. The course keys in `localStorage` are never read or written.

## Routes

| Route | Behaviour |
|---|---|
| `/reply-test` | New. Loaded on demand, so other pages don't download it. `noindex`. |
| All others | Unchanged when `VITE_LAUNCH_MODE` is `full`. It is currently `reply-test`, which closes the courses and links here from the homepage: see [LAUNCH-MODE.md](LAUNCH-MODE.md). |

The build also writes `dist/reply-test/index.html`, so link previews show this page's title and description. If a host ignores that file, the existing SPA rewrite in `vercel.json` (unchanged) still serves the page.

## Where things are

| Path | Contents |
|---|---|
| `src/pages/ReplyTest.tsx` | The page; picks curated or live |
| `src/features/reply-test/` | Screens, state machine, services, playbook, analytics, page metadata |
| `supabase/functions/_shared/reply-test/` | Contract, scenarios, validators, prompts, signing and limits, shared by browser and server |
| `supabase/functions/reply-test/` | Edge function entry point (`/round` and `/reply`) |
| `supabase/migrations/20261225_create_reply_test_limits.sql` | Call counters for live mode |
| `src/test/reply-test/`, `scripts/reply-test-e2e.mjs` | Tests |

Existing files changed: `src/App.tsx` (one lazy route with its own error screen), `vite.config.ts` (one build plugin), `supabase/config.toml` (one function entry), `CLAUDE.md` (one section). New at the root: `.env.example`.

**Versions:** round prompt `round-v2`, reply prompt `reply-v2`, schema version 1, every scenario template version 1.

**Coverage:** 14 scenarios (seven roles, two rounds) and 126 hand-written replies (three decisions, three tones each). Every one goes through the same validators as model output.

## Live mode

The page calls the server only if `VITE_REPLY_TEST_LIVE=true` at build time. The server calls a model only if **all** of these are set and valid; otherwise it returns curated content.

| Secret | Meaning |
|---|---|
| `REPLY_TEST_MODE` | `live` |
| `REPLY_TEST_PROVIDER` | `anthropic` (the only adapter) |
| `REPLY_TEST_MODEL` | Your choice. There is no default. |
| `REPLY_TEST_API_KEY` | A dedicated personal key. The courses' `ANTHROPIC_API_KEY` is deliberately not used. |
| `REPLY_TEST_SIGNING_SECRET` | At least 32 random characters. Also required for curated answers from the server. |
| `REPLY_TEST_DAILY_LIVE_CALLS` | Total provider attempts per UTC day |

Optional, with defaults: `REPLY_TEST_SESSION_MAX_LIVE_CALLS` (6, also the maximum), `REPLY_TEST_IP_HOURLY_LIVE_CALLS` (20), `REPLY_TEST_MODEL_TIMEOUT_MS` (12000), `REPLY_TEST_MAX_ROUND_OUTPUT_TOKENS` (1600), `REPLY_TEST_MAX_REPLY_OUTPUT_TOKENS` (900), `REPLY_TEST_EFFORT` (`low`; use `none` for a model that doesn't accept it), `REPLY_TEST_ALLOWED_ORIGINS` (exact extra origins, comma separated, for a preview site).

Set these with `supabase secrets set`. Never put them in `.env`: that file is committed, and `VITE_` values ship to the browser.

### Turning it on for a private pilot

1. Choose a model and a budget. Set a monthly spend limit on the provider account as a second line of defence.
2. Apply the migration, set the secrets, and deploy the function with `supabase functions deploy reply-test`. Merging this branch does none of these.
3. Add the preview site to `REPLY_TEST_ALLOWED_ORIGINS`, and build it with `VITE_REPLY_TEST_LIVE=true`.
4. Do the live evaluation in section 7 of the spec: at least three roles, one non-technical, checked by a person. Any invented fact blocks launch.
5. Watch the logs for `truncated` and `model_timeout`. Models that think before answering spend part of the output limit on it, so 1600 and 900 tokens may be too low.

**Worst-case daily cost** is `REPLY_TEST_DAILY_LIVE_CALLS` × (about 2,500 input tokens + 1,600 output tokens) at your model's price. The input figure is an estimate; the logs record real token counts.

### How spending is limited

Each provider attempt, repairs included, first reserves a slot in Postgres against three limits at once: per day, per exercise and per address per hour. If the database can't answer, no call is made. A request makes at most two attempts inside one 12-second deadline. The day limit is the real protection: exercise IDs and forwarded addresses can be faked, so the other two only slow abuse down.

### What happens when something fails

Provider errors, timeouts, refusals, invalid output and reached limits all return curated content with its label. A live situation stays on screen even if only the reply fails. If the server can't be reached, the page keeps every choice and offers one retry or the curated example.

## Privacy

- No login, no text box, no email access, nothing sent.
- In curated mode the exercise makes no request of its own. The site's existing Vercel page-view script and Google Fonts load here as on every other page.
- Exercise analytics are off. If `VITE_REPLY_TEST_ANALYTICS=true`, 15 named events carry fixed labels and a random exercise ID through the existing Vercel Analytics package, never message text. Update the privacy notice first.
- Live mode sends only synthetic scenario text and the chosen options to the provider. Check that provider's retention terms before launch.
- Server logs hold operation, outcome, template, versions, token counts and a coarse duration. Counters hold a daily-changing keyed hash of the address. Old counters are deleted (at most 2 days) the next time a call is reserved. Log retention follows your Supabase plan; the spec suggests 30 days.

## Decisions that differ from the spec

- **Limits return labelled curated content (200), not 429.** The learner can carry on without an error screen.
- **The optional "What bothered you most?" tap is not built.** It would add a step before the main decision.
- **Origins, not just same-origin.** The function runs on Supabase's domain, so it uses an exact allowlist.
- **The function skips Supabase's JWT check,** like the other functions here, because there is no login. Origin checks don't stop scripts; the caps do.

## Limits of the checks

The validators catch wrong quotes, invented times and amounts, claims that something was already done, and promises nobody controls. They can't prove a live reply is true. That is why live mode needs human review first.

In a one-off check with hand-written samples, they accepted 53 of 57 good replies and caught 19 of 21 bad ones. A wrongly rejected reply is replaced by a curated one. The two bad replies that got through were an implied promise ("it can go into this week's payment run") and an untested reassurance ("it should work fine"), so look for those when reviewing live output.
