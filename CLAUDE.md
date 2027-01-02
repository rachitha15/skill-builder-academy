# Untutorial — Claude Code Context

## What this project is
Untutorial is a hands-on learning platform at **untutorial.in**. Learners build real Claude Skills (SKILL.md files) through guided modules, get AI-graded feedback, and earn XP. No sign-up required.

## Tech stack
- React + TypeScript + Vite (port 8080 in dev)
- Tailwind CSS + shadcn/ui components
- Framer Motion for animations
- Supabase (auth-free; anonymous inserts for waitlist/survey)
- Vercel for hosting (`vercel.json` has SPA rewrite: all routes → `/`)

---

## Launch mode (temporary)
`VITE_LAUNCH_MODE` in `.env` is currently `reply-test`: the homepage asks people to join the 90-day challenge, links to the Reply Test, and every `/course` address shows a coming-soon page. Set it to `full` to restore the routes below. `vite.config.ts` picks the app at build time: `src/App.tsx` (full) or `src/launch/LaunchApp.tsx` (launch). Nothing in `src/launch/` may import a course page, course context or the Supabase client. Details: `docs/reply-test/LAUNCH-MODE.md`. Browser checks: `node scripts/launch-mode-e2e.mjs`.

---

## Current routes

| Route | Component | Notes |
|-------|-----------|-------|
| `/` | `HomePage` | Platform homepage — hero, 3 course cards, testimonials |
| `/course` | redirect | → `/course/skills` (backward compat) |
| `/course/skills` | `CourseSkills` | Merged course page: hero + live module list + bottom sections |
| `/course/skills/:id` | `LessonView` | Individual module lesson + challenge workspace |
| `/course/module/:id` | `ModuleRedirect` | → `/course/skills/:id` (backward compat) |
| `/course/complete` | `CourseComplete` | Certificate + download + waitlist |
| `/survey` | `Survey` | Anonymous post-course survey |

---

## Key files

### Pages
- `src/pages/HomePage.tsx` — platform homepage; "Join Waitlist" for coming soon courses inserts into `course_interest_waitlist` Supabase table
- `src/pages/CourseSkills.tsx` — merged course page (was Landing.tsx + CourseMap.tsx); module cards navigate to `/course/skills/:id`; CTA logic: no progress → "Start Module 1 →", in progress → "Continue →", all done → "View Certificate 🎉"
- `src/pages/LessonView.tsx` — lesson + challenge split panel; all nav points to `/course/skills`
- `src/pages/CourseComplete.tsx` — inserts into `waitlist` table (email + total_xp); "← Back to Course Map" → `/course/skills`

### State
- `src/context/CourseContext.tsx` — localStorage key: **`untutorial-progress`** — do not rename
- `src/data/courseData.ts` — 7 module definitions (MODULE_DATA)
- `src/lib/validation.ts` — XP calculation, frontmatter/instructions/edge case validators
- `src/lib/layer2Evaluator.ts` — calls `evaluate-description` Supabase edge function

### Supabase tables
| Table | Used by | Schema |
|-------|---------|--------|
| `waitlist` | `CourseComplete.tsx` | `email` (text, unique), `total_xp` (int) |
| `course_interest_waitlist` | `HomePage.tsx` | `email`, `course_interest`, `created_at` |
| `survey_responses` | `Survey.tsx` | survey answers |

---

## Courses

### Live
- **Build Your First Claude Skill** — 7 modules, ~2 hours, available at `/course/skills`

### Coming soon (waitlist on homepage)
- **Build Reusable AI Workflows** — ~2 hours
- **Product Thinking for Engineers** — ~2 hours

---

## Things that must not change
- localStorage key `untutorial-progress`
- State shape in `CourseContext.tsx`
- `vercel.json` SPA rewrite
- Supabase `waitlist` table schema (used in CourseComplete)

---

## Recent changes (March 2026)
- Refactored routing: separated homepage (`/`) from course page (`/course/skills`)
- Created `HomePage.tsx` — new platform homepage with course catalog
- Created `CourseSkills.tsx` — merged Landing + CourseMap into one unified course page
- Deleted `Landing.tsx` and `CourseMap.tsx`
- Added `/course` → `/course/skills` redirect and `/course/module/:id` → `/course/skills/:id` redirect
- Created `course_interest_waitlist` Supabase table for homepage waitlist
- Updated all internal navigation in `LessonView.tsx` and `CourseComplete.tsx` to use `/course/skills`
- Hardened all 5 edge functions: CORS locked to `https://untutorial.in`, input length caps added

---

## Security setup

### Claude API protection
- `ANTHROPIC_API_KEY` stored as Supabase secret — never in browser or JS bundle
- All Claude calls go through Supabase edge functions (server-side only)

### Edge function hardening (all 5 functions)
- CORS: `Access-Control-Allow-Origin` restricted to `https://untutorial.in` (was `*`)
- Input length caps to prevent token abuse:
  - `evaluate-description`: description ≤ 3,000 chars
  - `evaluate-instructions`: instructions ≤ 8,000 chars
  - `evaluate-triggers`: description ≤ 3,000 chars, each query ≤ 500 chars
  - `evaluate-messy-inputs`: instructions ≤ 8,000 chars
  - `evaluate-final`: skillmd ≤ 15,000 chars, userNotes ≤ 5,000 chars

### Known gaps
- No per-IP rate limiting on edge functions (curl bypasses CORS)
- Recommended: set a monthly spend cap at console.anthropic.com → Billing

---

## The Lens — Course 2

### Routes

| Route | Component | Notes |
|-------|-----------|-------|
| `/course/lenny` | `LennyCoursePage` | Topic selection (if no topic) or mission list |
| `/course/lenny/:id` | `LennyLessonView` | Individual mission lesson + challenge |
| `/course/lenny/complete` | `LennyCourseComplete` | Certificate + playbook download + waitlist |

All 3 Lenny routes are wrapped with `<LennyCourseProvider>` in `App.tsx`.

### Pages
- `src/pages/LennyCoursePage.tsx` — Topic selection grid (5 topics) → dispatches `SELECT_TOPIC` → navigates to Mission 1. Once topic selected, shows mission list with CTA logic.
- `src/pages/LennyLessonView.tsx` — 6-mission lesson + challenge split panel. Uses `LennyCourseContext`. Labels: "Mission X" not "Module X".
- `src/pages/LennyCourseComplete.tsx` — Certificate with topic + XP. Download `.md` playbook. Waitlist inserts into `course_interest_waitlist` with `course_interest: 'lenny-advanced'`.

### Context
- `src/context/LennyCourseContext.tsx`
- localStorage key: `untutorial-lenny-progress` (DO NOT RENAME)
- State: 6 modules + `selectedTopic: string | null` + `playbook: PlaybookSection[] | null`
- Extra actions: `SELECT_TOPIC` (locks topic, unlocks Mission 1), `ADD_PLAYBOOK_SECTION`

### Lib files
- `src/lib/lennyValidation.ts` — `validateSearchBrief()`, `validateSynthesisPrompt()`, `calculateLennyXP()`
- `src/lib/lennyLayer2Evaluator.ts` — `evaluateSearchBrief()`, `evaluateSynthesisPrompt()`, `lennySearch()`

### Components
- `src/components/LennyXPCounter.tsx` — XPCounter wired to `useLennyCourse()`
- `src/components/lenny-workspaces/LennyMultipleChoiceWorkspace.tsx` — Missions 1 & 2
- `src/components/lenny-workspaces/LennyCodeEditorWorkspace.tsx` — Missions 3 & 4
- `src/components/lenny-workspaces/LennyLiveSearchWorkspace.tsx` — Mission 5 (live RAG search)
- `src/components/lenny-workspaces/LennyPlaybookWorkspace.tsx` — Mission 6 (playbook display)

### Edge functions (3 new, deploy with `supabase functions deploy`)
- `evaluate-search-brief`: `{ brief: string, topic: string }`, brief ≤ 5,000 chars
- `evaluate-synthesis-prompt`: `{ instructions: string, topic: string, rawChunks: string }`, instructions ≤ 5,000 chars, rawChunks ≤ 10,000 chars
- `lenny-search`: `{ query: string, sourceFilter: 'newsletter'|'podcast'|'both', threshold: number, topic: string }`, query ≤ 500 chars. Uses `OPENAI_API_KEY`, `NEON_DATABASE_URL`, `ANTHROPIC_API_KEY`.

### Data files (no changes)
- `src/data/lennyLabData.ts` — `LENNY_MODULE_DATA`, `LENNY_TOPICS`, `MISSION_1_SCENARIOS`
- `src/data/lenny/mission_2_embeddings.json` — guess_the_pair data per topic
- `src/data/lenny/mission_4_synthesis.json` — raw_chunks for synthesis evaluation
- `src/data/lenny/stats.json` — aggregate counts shown on topic selection page

### XP config (6 modules)
| Module | maxXP | minPass | Notes |
|--------|-------|---------|-------|
| 1 | 150 | 3/4 | Multiple choice — chunking |
| 2 | 150 | 1/1 | Guess the pair — embeddings |
| 3 | 300 | 3/6 | Search brief — retrieval |
| 4 | 400 | 3/6 | Synthesis prompt — RAG |
| 5 | 250 | 2/3 | Live search — build playbook |
| 6 | 0 | auto | Completion only |

---

## The 90-day challenge

Optional signup, feedback, public progress and a private owner page. Everything stays free and open without joining. Full notes: `docs/challenge/README.md`.

- **Joining is the main call to action** (the owner's choice): the top of the launch homepage (`src/launch/ChallengeSection.tsx`), a closed panel on the Reply Test's first screen (`Meet.tsx`), and after the card is copied (`ReplyTest.tsx`, `InstructionCard.tsx`). Trying without joining must stay possible and easy to find. Shared parts: `src/features/challenge/`
- Visits and joins are counted by source (`counts.ts`), as page views such as `/challenge/joined/instagram`. Never an email
- Server: Vercel functions in `api/` (`challenge`, `owner`, `unsubscribe`), with their code in `server/challenge/`. Relative imports there need `.js` endings, or they fail on Vercel. No Supabase edge function is involved
- Data: `challenge_*` tables and functions in `supabase/migrations/20261227_create_challenge.sql`. RLS with no policies: only the server's secret key can use them. Never query them from the browser
- Server settings (`CHALLENGE_*`) live in Vercel, never in `.env` or a `VITE_` variable. Without them the page says its numbers are unavailable and everything else works
- "Helped" counts people who joined and said a challenge helped with real work, once each. Signups and "useful" ratings never count towards the 100
- Never tell a visitor that an email has already joined, and never give a browser access to a signup because someone typed its email
- `VITE_CHALLENGE_START_DATE` in `.env` is day 1 in India: 1 January 2027, so day 90 is 31 March
- Dashboard: `/api/owner`. Tests: `npm test`, plus `scripts/challenge-e2e.mjs`

---

## The Reply Test

"Train your AI intern in 60 seconds": a short standalone exercise at `/reply-test`. See a padded AI draft, tap up to two things to change, watch the same feedback shape a different email, copy an instruction card. Challenge #1 of the 90-day challenge. Linked from the homepage only in launch mode. Full notes: `docs/reply-test/README.md`.

- Page: `src/pages/ReplyTest.tsx` (lazy route in `App.tsx`); everything else in `src/features/reply-test/`
- Emails, card, word highlighting, live-draft checks and prompts: `supabase/functions/_shared/reply-test/`. The browser and the edge function both import this folder, so keep it free of React, Deno and Node APIs and keep the `.ts` import extensions
- `tasks.ts` holds one hand-written draft per set of choices (11) for each of the two emails. Every draft keeps every fact and adds none. `src/test/reply-test/content.test.ts` checks the facts; a person must check that nothing was added. The unedited draft is padded, never broken: both votes must stay reasonable
- Never say the AI was trained, fine-tuned or will remember outside this page. The effect comes from written instructions
- sessionStorage key: `untutorial-reply-test` (taps only, tab only; never touches the two course keys)
- Robot clips: `src/features/reply-test/assets/`. Silent animated pictures that play once, with stills for reduced motion. Nothing may wait for them
- **No model by default.** The `reply-test` edge function (`/drafts`) and the `reply_test_counters` migration exist for one optional button. It needs `VITE_REPLY_TEST_LIVE_PROVIDER` plus the required `REPLY_TEST_*` secrets listed in the README, including a dedicated API key and a daily call cap. It sends choices, never text
- Bump `PROMPT_VERSION` in `prompts.ts` whenever a prompt or an instruction in `card.ts` changes
- `vite.config.ts` writes `dist/reply-test/index.html` with this page's share text and `noindex`. To allow indexing, set `indexable` in `src/features/reply-test/page-meta.json`
- Usage events are on (`VITE_REPLY_TEST_ANALYTICS` in `.env`). They are page views in the existing Vercel Analytics, such as `/reply-test/vote/with`, because custom events need a paid plan. Fixed labels only, never text or IDs
- Tests: `npm test`, plus `scripts/reply-test-e2e.mjs` in a browser

---

## The Briefing Test (private preview)

Challenge #2 at `/briefing-test`: give Pip two sources and a clear request, then rerun the same setup when a late message arrives. Full notes and pilot script: `docs/briefing-test/README.md`.

- **Not public.** `vite.config.ts` leaves it out of Vercel production builds (`VERCEL_ENV`). Don't link to it or add it to `CHALLENGES` until the owner releases it
- Page: `src/pages/BriefingTest.tsx`, routed only in `LaunchApp.tsx`. Everything else: `src/features/briefing-test/`. It reuses parts of `src/features/reply-test/`, which is live: check that page after changing them
- No AI, server or database. Say that answers were written in advance, and never that a real AI is sure to do the same
- Figures, documents, claims and their source lines are all built from `sources.ts`. Don't write a number anywhere else
- Usage events send only the fixed labels in `analytics.ts`, never anything typed
- sessionStorage key: `untutorial-briefing-test`
- Tests: `npm test`, plus `scripts/briefing-test-e2e.mjs` in a browser
