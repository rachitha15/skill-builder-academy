# The Reply Test: how it works and how to run it

"Train your AI intern in 60 seconds", at `/reply-test`. A learner sees a padded email from an AI intern, taps what they would change, watches the same feedback shape a different email, and leaves with an instruction card for their own AI tool.

**Status: private preview.** Everything runs in the browser, from hand-written examples. The optional live comparison is written and tested against a fake provider only. It has never called a real model, and it is off.

`01-PRD.md`, `02-TECH-SPEC.md` and `START-HERE.md` describe version 1. Version 3 replaced the "spot the false promise" exercise, its 13 extra drafts and the style builder. They are in the git history at `5f8bfda6`.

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

The browser script needs Playwright, which is not a project dependency. Set `SHOT_DIR` to a folder to save screenshots. On a machine without IPv6, add `--host 127.0.0.1` to the preview command and use that address. `node scripts/launch-mode-e2e.mjs` builds and checks launch mode, full mode and the live comparison's failures.

The edge function needs Deno:

```bash
cd supabase/functions/reply-test && deno check index.ts
```

## What a visitor sees

| Screen | What happens |
|---|---|
| 1. Meet your AI intern | A closed "Join first" panel for the 90-day challenge, then a situation, the facts, and a draft that is correct but padded. |
| 2. What would you change before sending this? | Up to two of four preferences, or "I'm happy with this version". The email changes with each tap, and new words are marked. |
| 3. Your intern remembered | A different email with different facts, written with and without the same preferences. One optional tap, which can be changed: which would you send? Either answer is fine. |
| 4. Take your intern with you | A card to copy: their preferences, four rules, and a list of what to tell the AI for each email. Short, closed guides for ChatGPT and Claude, then an optional signup. Once the card is copied, the main button leads to that signup. |

Someone who is happy with the first draft isn't told that feedback was remembered. They see the usual draft beside one with a single instruction added. If they prefer that one, its instruction goes on their card.

Back, Forward and refresh work at every step. Following a link to the page after finishing starts a new run. Taps are kept in `sessionStorage` under `untutorial-reply-test`, for that tab only, for up to 12 hours. Nothing is typed. The course keys in `localStorage` are never read or written.

The page is `noindex`. The build writes `dist/reply-test/index.html` so link previews show this page's own title and description.

## Where things are

| Path | Contents |
|---|---|
| `src/pages/ReplyTest.tsx` | The page |
| `src/features/reply-test/` | Screens, state machine, history, events, page metadata, robot pictures |
| `supabase/functions/_shared/reply-test/tasks.ts` | Both emails: facts, and a draft for each of the 11 sets of choices |
| `supabase/functions/_shared/reply-test/card.ts` | The choices, and the instruction card |
| `supabase/functions/_shared/reply-test/check-draft.ts` | Checks a live draft against the facts |
| `supabase/functions/reply-test/` | Edge function entry point (`/drafts`) |
| `supabase/migrations/20261225_create_reply_test_limits.sql` | Call counters for the live comparison |
| `src/test/reply-test/`, `scripts/reply-test-e2e.mjs` | Tests |

## Changing an email

Edit `tasks.ts` and run `npm test`. The tests check each fact, number and promise, but they can't prove that nothing was added, so read each draft you change against the facts. Every draft must state every fact, with the same numbers, times and certainty, and add none. The draft with no preferences must stay usable: if nobody could reasonably vote for it, the comparison is rigged.

## The robot

The three clips came from the reel's originals, which have a green background. The background was removed, and each became a silent animated picture (WebP, 12 frames a second, under 220 KB) that plays once. There is no video player, so phones that block autoplay still show it. People who ask for reduced motion get a still picture. Nothing on the page waits for a picture to load.

## Survey figures on the homepage

The homepage (`src/launch/LaunchHome.tsx`) quotes three surveys. **The sources could not be opened from the build environment.** The wording and figures were checked against search-result extracts only:

| Figure | Extract found |
|---|---|
| 25%, Omni Calculator | "Among workers who use AI for work messages, 1 in 4 (25%) say their writing now sounds less like them and more generic" |
| 70%, Pipedrive | 70% of those who use AI to communicate say it's at least somewhat important that the output sounds like them |
| 20%, Preply | "Nearly one in five workers, 20%, say they spend roughly the same amount of time editing AI output as they would have spent writing from scratch" |

The brief asked for "23% spend as much time or more" from Preply. That figure was not found, so the page uses the 20% that was. Open all three before launch.

## The optional live comparison

With it, the third screen has one more button, **Watch Groq's AI write both**. One press asks a model for both drafts: same task, same facts, same model. The only difference is that one request also carries the learner's preferences, in the exact words saved to their card. The request holds the choices and a random visit ID. There is no text to send.

One press makes at most two model calls, with no retry. The browser shows the button only if `VITE_REPLY_TEST_LIVE_PROVIDER` is `groq` or `anthropic` at build time. The server calls a model only if **all** of these are set and valid:

| Secret | Meaning |
|---|---|
| `REPLY_TEST_MODE` | `live` |
| `REPLY_TEST_PROVIDER` | `groq` or `anthropic`. Must match the browser's setting, or the server refuses. |
| `REPLY_TEST_MODEL` | Defaults to `openai/gpt-oss-20b` for Groq. Required for Anthropic. |
| `REPLY_TEST_API_KEY` | A dedicated personal key. The courses' `ANTHROPIC_API_KEY` is deliberately not used. |
| `REPLY_TEST_HASH_SECRET` | At least 32 random characters |
| `REPLY_TEST_DAILY_LIVE_CALLS` | Total model calls per UTC day. Each press uses two. |

Optional, with defaults: `REPLY_TEST_SESSION_MAX_LIVE_CALLS` (4), `REPLY_TEST_IP_HOURLY_LIVE_CALLS` (20), `REPLY_TEST_MODEL_TIMEOUT_MS` (12000, at most 13000 because the browser stops waiting after 20 seconds), `REPLY_TEST_MAX_OUTPUT_TOKENS` (800), `REPLY_TEST_EFFORT` (`low`; `none` leaves it out), `REPLY_TEST_ALLOWED_ORIGINS` (exact extra origins, comma separated, for a preview site).

Set these with `supabase secrets set`. Never put them in `.env`: that file is committed, and `VITE_` values ship to the browser.

### Turning it on for a private pilot

1. Read the provider's current limits and data terms ([Groq's limits](https://console.groq.com/docs/rate-limits)). Set the daily cap below the real free limit.
2. Apply the migration, set the secrets, and deploy with `supabase functions deploy reply-test`. Merging this branch does none of these.
3. Add the preview site to `REPLY_TEST_ALLOWED_ORIGINS`, and build it with `VITE_REPLY_TEST_LIVE_PROVIDER=groq`.
4. Press the button for all ten sets of preferences and read every result. That is 20 calls: set the daily cap above 20, raise `REPLY_TEST_IP_HOURLY_LIVE_CALLS`, and reload the page after every two presses.
5. Watch the logs for `invalid_output`, `model_truncated` and `model_timeout`.

### Limits and failures

Each call first reserves a slot in Postgres against three limits at once: per day, per visit and per address per hour. If the database can't answer, no call is made. The daily limit is the real protection: visit IDs and forwarded addresses can be faked, so the other two only slow abuse down.

If the key is missing, a limit is reached, or the model times out, fails, returns broken JSON or fails the checks, the page says so and keeps the written examples.

Both drafts are checked in the server and again in the browser: every fact present, numbers in the right places, no new numbers, days, reasons, commitments, links or placeholders. The checks work by pattern, so a wrong or invented detail could still pass. Read real results before turning this on for anyone else.

## Privacy

- Apart from usage events, the exercise makes no request of its own for people who haven't joined the 90-day challenge. For those who have, it records that they finished. The site's existing Vercel page-view script and Google Fonts load here as on every other page.
- Nobody types or pastes anything. Untutorial never connects to anyone's email. The card's guides point people to their own AI account.
- Usage events are on (`VITE_REPLY_TEST_ANALYTICS` in `.env`), and the first screen says so. They hold fixed labels only: no ID, no text. See below.
- After the card, people can say if it was useful and join the 90-day challenge. Both are optional, and nothing is sent until they press a button. See `docs/challenge/README.md`.
- Server logs hold operation, outcome, versions, token counts and a coarse duration. Counters hold a daily-changing keyed hash of the address. Counters more than 2 days old are deleted the next time a call is reserved.
- The function skips Supabase's JWT check, like the others here, because there is no login.

## Reading the usage events

They go to the Vercel Analytics the site already uses, as page views. Vercel's custom events need a paid plan, and page views don't. In Vercel, open the project, then **Analytics**, and look under **Pages**:

| Page | Meaning |
|---|---|
| `/reply-test/start/…` | Opened the exercise, and where from: `instagram`, `linkedin`, `youtube`, `direct` or `other`. The label carries over from the homepage. For the links to share, see "Links to share" in `docs/challenge/README.md`. |
| `/reply-test/feedback/…` | Tapped a choice: `status`, `short`, `plain`, `formal` or `as_is` |
| `/reply-test/rewrite-seen` | Saw the first rewrite |
| `/reply-test/second-email/…` | Reached the second email, and how long it took from the start |
| `/reply-test/vote/…` | Voted `with` or `without` feedback |
| `/reply-test/copied` | Copied the card |
| `/reply-test/useful/…` | Answered `yes`, `somewhat` or `no` (before the 90-day challenge, `a_little`) |

Compare **visitors**, not views: someone who taps a choice twice adds two views. These steps also add to the site's total page views. One full run is about 10 views. Vercel's free plan includes 50,000 a month, then pauses counting without charging.
