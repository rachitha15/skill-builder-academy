# The 90-day challenge

Optional signup, feedback, public progress and a private owner page. The Reply Test and every future challenge work without any of it.

**Status: launched on 1 January 2027.** If a setting is missing or the database is paused, the homepage says "The live progress numbers aren't available right now" and joining says it couldn't be confirmed.

## Set it up

### 1. Create the tables

In Supabase, open **SQL Editor**, paste all of `supabase/migrations/20261227_create_challenge.sql` and run it. It either works completely or changes nothing. It doesn't touch any existing table.

To check it: **Table Editor** shows five tables starting `challenge_`, and `challenge_catalogue` has one row, `reply-test`.

### 2. Add three settings in Vercel

Open the project, then **Settings**, then **Environment Variables**. Mark the last two as sensitive.

| Name | Value |
|---|---|
| `CHALLENGE_SUPABASE_URL` | Your project's address, `https://<project>.supabase.co` |
| `CHALLENGE_SUPABASE_SECRET_KEY` | In Supabase, **Settings**, then **API Keys**: a secret key (`sb_secret_…`). The older `service_role` key works too. |
| `CHALLENGE_OWNER_PASSWORD` | A password for your dashboard. At least 16 characters, from a password manager. |

The secret key can read and change everything in the Supabase project. Don't put it in `.env`, a `VITE_` name, a message or a screenshot.

**Production and Preview share one database here.** It's simpler, but signups made on a preview count in the live numbers, so press **Leave** after testing. To keep them apart, use a second free Supabase project and give Preview that project's values.

Settings apply to new deployments only, so redeploy after adding them.

### 3. Start date

Day 1 is 1 January 2027, so day 90 is 31 March. To change it, edit the first day in India in `.env`, then deploy:

```
VITE_CHALLENGE_START_DATE="2027-01-01"
```

The homepage shows "Day 1 of 90" and so on, changing at midnight in India. Before a future date it shows "Starts" and the date. If it's blank, no date appears. A mistyped date stops the build.

### 4. Welcome email (optional)

Nothing is sent until you add both of these in Vercel, for **Production** only. The code is written for [Resend](https://resend.com), which needs an account and a domain you've verified there.

| Name | Value |
|---|---|
| `CHALLENGE_EMAIL_API_KEY` | A Resend key that can only send |
| `CHALLENGE_EMAIL_FROM` | `Rachitha <hello@untutorial.in>`, at the domain you verified |

It sends one short email, and only to people who tick the box. An address gets at most one a month, however often it joins. If it fails, the signup still counts. The page never says that an email was sent.

### Bringing the courses back

The homepage section, with the progress numbers, day counter and signup, shows only in launch mode. With `VITE_LAUNCH_MODE` set to `full`, people can join, answer and leave only inside the Reply Test.

## Your dashboard

Open `https://www.untutorial.in/api/owner` and enter the password. You stay signed in for 12 hours. Ten tries an hour are allowed from one connection. To sign out everywhere, change the password in Vercel and redeploy. If it says "This page isn't set up yet", the page names the setting to check.

It shows signups and their dates, who agreed to emails, who finished, ratings, real-work answers and comments. Ratings from people who joined and anonymous ratings are separate.

**Emailing people about a new challenge.** Download the CSV just before you send, so it leaves out anyone who has unsubscribed. Every row has that person's own `unsubscribe_link`: put it in their email. Never put one person's link in an email to everyone.

## Links to share

These open the page that asks people to join, and count where they came from:

- `https://www.untutorial.in/?source=instagram`
- `https://www.untutorial.in/?source=linkedin`
- `https://www.untutorial.in/?source=youtube`

In Vercel, open **Analytics** and look under **Pages**. Compare visitors, not views.

| Page | Counts |
|---|---|
| `/challenge/visit/…` | Opened the join page |
| `/challenge/joined/…` | Joined, from the join page or inside a challenge |
| `/reply-test/start/…` | Opened Challenge #1 |

A link to `/reply-test?source=…` skips the join page and opens Challenge #1 directly. Your dashboard has the exact number of signups: analytics can miss people who block it, and counts someone who joins twice.

## What counts

| Number | Counts |
|---|---|
| Professionals joined | Emails signed up. They aren't verified, so a mistyped or borrowed one counts too. |
| Challenges released | Rows in `challenge_catalogue` whose release date has passed |
| People helped, of 100 | People who joined and answered "Tried it; it helped" for at least one challenge. Each person once. If they change the answer, they stop counting. |

A "Yes" to "Was this challenge useful?" never counts as helped. The public numbers can be up to a minute old.

**One browser per person.** The browser that joined holds a random code that proves it. Typing the same email in another browser gives the same thank-you, but no access: otherwise anyone could type your email and answer for you. Answers from that second browser appear on the dashboard as "Not counted". Fixing this needs a link sent by email, so it can wait until email is set up.

## What is stored

| Where | What |
|---|---|
| `challenge_participants` | Email, signup time and place, whether and when they agreed to emails, a hash of the browser's code |
| `challenge_completions` | Who finished which challenge, once each |
| `challenge_feedback` | Rating, optional comment and real-work answer, once per person or anonymous browser for each challenge |
| `challenge_rate_limits` | A scrambled form of the network address, deleted after an hour the next time anyone sends something. If the welcome email is on, also a scrambled form of the email address for 30 days, so it isn't emailed twice. |

Cookies are set only when someone joins or sends feedback. One readable cookie remembers what they did, so the page doesn't ask twice. It holds no email. **Leave** deletes everything that browser sent: the signup, its answers and any rating given before joining. The delete button in an email removes the signup and the answers saved with it. It can't find a rating given before joining, because that was never linked to the email, and the page says so.

While someone is joining, the browser keeps a random code in `localStorage` (`untutorial-joining`) until the signup is confirmed, so trying again after a dropped connection still counts as the same browser.

Server logs hold the action and its result, never an email, comment or address.

## Why it's built this way

The site had no server code apart from the old Supabase edge functions, which this must not depend on. Three small Vercel functions in `api/` deploy with the site, need no new service and no change to `vercel.json`. The browser never talks to the database, so the tables need no public access. Each action is one database function, so a count can't be half updated.

There was no owner login to reuse. One password, checked on the server, was smaller and safer than adding accounts. The dashboard is a plain page made by the server, so none of it is in the site's public code.

## Adding a challenge

1. Insert a row in `challenge_catalogue`: an `id` like `meeting-notes`, a title, and a `released_at`.
2. Add it to `CHALLENGES` in `src/features/challenge/config.ts` with the same `id`.
3. If people can join from its last page, add its name to `SOURCES` in `src/features/challenge/contract.ts` and to the `join_source` check in the database.
4. On its last page, call `finish(id)` and show `<ChallengeFeedback>` and `<JoinChallenge>`, as `InstructionCard.tsx` does.

## Undo it

- **Turn it off:** delete `CHALLENGE_SUPABASE_SECRET_KEY` in Vercel and redeploy. Signups stop and nothing is lost.
- **Remove the feature:** revert the merge.
- **Delete the data:** download the CSV, then run `docs/challenge/rollback.sql` in the SQL Editor. This is permanent.

## Try it and test it

`npm run dev` has no server functions. To run the whole thing with a throwaway database in memory:

```bash
npm i --no-save @electric-sql/pglite playwright && npx playwright install chromium
```

```bash
npm run build && node scripts/challenge-server.mjs
```

```bash
npm test
```

```bash
node scripts/challenge-e2e.mjs
```

The last one checks the counts, limits, permissions and dashboard, then uses the pages in a browser. It never uses a live project.
