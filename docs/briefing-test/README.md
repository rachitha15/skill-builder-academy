# The Briefing Test: how it works and how to pilot it

Challenge #2, at `/briefing-test`. A learner gives Pip two documents and a clear request, gets a briefing whose every claim opens the exact line it came from, then adds a late message and reruns the same setup. 38 confirmed becomes 46, and **Wait** becomes **Ready**. They set Pip up for a different job, then leave with a workflow for their own work.

**Status: private preview.** Everything is written in advance and runs in the browser. There is no live AI, no signup, and no link to it from any page.

## It can't reach the live site by accident

`vite.config.ts` leaves the page out of any build where Vercel sets `VERCEL_ENV` to `production`, so there the address shows "page not found". Previews and local builds have it, always with `noindex`. It exists only while `VITE_LAUNCH_MODE` is `reply-test`.

**To release it later:** change `briefingTestIncluded` in `static-page.ts`, write public share text in `page-meta.ts`, decide on `noindex`, and follow "Adding a challenge" in `docs/challenge/README.md`.

## Run it and test it

```bash
npm ci && npm run dev
```

Open `http://localhost:8080/briefing-test`.

```bash
npm test
```

```bash
npm run build && npx vite preview --port 4173
```

With that running, in a second terminal:

```bash
BASE_URL=http://localhost:4173 node scripts/briefing-test-e2e.mjs
```

`SHOT_DIR` saves screenshots and `ONLY=keyboard` runs one part. `scripts/launch-mode-e2e.mjs` checks that a production build leaves the page out.

## What a visitor sees

| Step | Screens | What happens |
|---|---|---|
| 1. The setup | `setup` | The manager's question and two documents to open, or not. |
| 2. Get Pip working | `ask`, `briefing` | Hand over both documents and choose a request. Two thinner requests get correct but thin answers, and one tap improves them. Then the briefing: **Wait**. |
| 3. The surprise | `message`, `updated` | Add the message to what Pip already has and run it again. The 8 held seats fill in where they are. The learner tells their manager what changed, then sees what to check. |
| 4. Try it elsewhere | `elsewhere` | Weekend cover. The learner picks the documents, the question and what to check. Pip answers from only what it was given, so a gap shows in the answer. |
| 5. Take it to work | `workflow` | Six tasks, each with its own sources, rule and check, already filled in. Edit, copy, or practise with Pip's files. |

Back, Forward and refresh work on every screen. Choices and edits are kept in `sessionStorage` under `untutorial-briefing-test`, in that tab only, for up to 12 hours.

## Where things are

| Path in `src/features/briefing-test/` | Contents |
|---|---|
| `sources.ts` | Both made-up jobs: documents, figures, claims and the lines behind them, answers |
| `workflow.ts` | The six workflow cards, and Pip's practice files and prompt |
| `state.ts`, `use-step-history.ts` | What is open when, refresh recovery, the Back button |
| `analytics.ts` | The only labels that can be sent |
| `components/` | The screens |

Pip, buttons, panels, copying and the page-view counter come from `src/features/reply-test/`. The Reply Test's behaviour didn't change: `Choice` is now exported, and `usePageMeta` can take another page's details.

**Changing a figure:** edit the numbers at the top of `sources.ts`. The documents, claims, seats, files and prompt are built from them, and `npm test` checks the arithmetic and every reference.

## Usage events

Anonymous page views in the Vercel Analytics the site already uses, on or off with `VITE_REPLY_TEST_ANALYTICS`. In Vercel, open **Analytics**, switch the environment to **Preview**, and look under **Pages**. Each is counted once per run.

| Page, after `/briefing-test` | Meaning |
|---|---|
| `/start/…` | Opened it, and where from |
| `/asked/…` | First request and any later one: `summary`, `yes-no` or `full` |
| `/briefing-seen` | Saw the first briefing |
| `/source-opened/…` | Opened a source, by screen: `setup`, `ask`, `briefing`, `updated` or `elsewhere` |
| `/update-applied` | Reran with the message |
| `/decision/…` | Told the manager why: `moved` is right, `new-people` and `still-held` aren't |
| `/scenario-tried/…` | Asked Pip about the second job: `solved`, `missing-source` or `wrong-question` |
| `/scenario-solved`, `/scenario-check/…` | Got there, and what they would check |
| `/workflow/…`, `/copied/…` | Made or copied a card, by task |
| `/files/…` | Took a practice file or prompt |
| `/complete/…` | Made their first card, and how long it took |
| `/feedback` | Copied their answer to the last question. The answer itself is never sent. |

With three people, watching them tells you more than these numbers.

## Limits

- **Free-text feedback isn't stored.** The learner copies it and sends it to you. The existing feedback table only accepts a challenge listed in the live database, and needs a "useful" rating with every comment. Connecting it means changing that database, so it can wait for release.
- Pip's answers are fixed. The page shows the method, not how well a real AI follows it. The practice files are for that.
- The prompt hasn't been tried in ChatGPT or Claude. Run it in both, with the practice files, before the pilot.
- Some browsers inside other apps, like Instagram's, block downloads. "Can't attach files?" has the same content as text.
- A copied card shows interest. It doesn't show that someone can do this alone.

## Pilot script: three people, about 20 minutes each

**Who:** three people who have done Challenge #1 and mostly use ChatGPT or Claude for questions and writing. Ask them to have one real, non-confidential task in mind.

**Before:** open the preview on their own phone. Ask: "When did you last use AI for work, and what did you give it?" Write down the answer.

**Say:** "I'm testing this page, not you. Think aloud. I won't help unless you're stuck." Then start a timer and stay quiet.

**Watch for:** opening a source without being told; rereading; anything they say when 38 becomes 46; what they leave out in the weekend job.

**Right after the update, before they answer the manager on screen,** ask them to pause:

1. "Why did the recommendation change?"
2. "How do you know? Show me."
3. "What would you check before you send it?"

**At the end, with the page closed:**

4. "Pick a task from your own week. What would you give the AI, what would you ask, and what would you check?" Don't offer examples.
5. "And when something changes on Wednesday?"
6. "What would you actually use this for, if anything?"

**Two or three days later:** "Did you use it for anything? What did you give it, and what did you check?" Ask to see it, with private details hidden.

| Measure | Counts as yes | Doesn't count | Target |
|---|---|---|---|
| Can verify the change | Unprompted, opens or points to the message, and says the same 8 people moved from held to confirmed | "It went up", or repeating Pip's words without showing the line | 2 of 3 |
| Can use it elsewhere | For their own task, names at least two real sources, a decision or rule, and one fact to check | Liking it, finishing, copying the card, or choosing a ready-made task unchanged | 2 of 3 |

**If it misses:** if nobody opens a source, make that the next thing to fix. If they can explain the update but can't describe their own task, work on steps 4 and 5. If they finish in under two minutes and remember little, slow the update down.
