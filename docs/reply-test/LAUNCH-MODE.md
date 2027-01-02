# Launch mode

A temporary version of the site that asks people to join the 90-day challenge and try its first exercise, the Reply Test. One setting controls it, in `.env`:

```
VITE_LAUNCH_MODE="reply-test"   # launch mode
VITE_LAUNCH_MODE="full"         # the full site with its courses
```

**To bring the courses back**, change the value to `full` and deploy. Nothing else needs undoing. The homepage that asks people to join the 90-day challenge shows only in launch mode, so it goes too: see `docs/challenge/README.md`. The setting is read when the site is built, so every change needs a new deployment. A variable with the same name in Vercel's settings overrides the file. A misspelt or blank value stops the build.

## What each address shows

| Address | Launch mode | Full |
|---|---|---|
| `/` | Challenge homepage (`src/launch/LaunchHome.tsx`) | Original homepage |
| `/course` and everything under it | Coming-soon page, at the same address | Original pages and redirects |
| `/reply-test` | The Reply Test | The Reply Test |
| `/briefing-test` | Private preview of Challenge #2. Page not found on the live site: see `docs/briefing-test/README.md` | Page not found |
| `/survey` | Unchanged. Not linked, but old links work | Unchanged |

The page title, description, structured data and share image also change, so link previews stop advertising the courses.

## How it works

`src/main.tsx` starts `@/app-entry`. That is `src/App.tsx` (the full site) unless the setting is `reply-test`, when `vite.config.ts` points it at `src/launch/LaunchApp.tsx`. `App.tsx`, the course pages, their data and the edge functions are not changed. The launch build contains no course code, so it can't call the course functions.

**Existing learners.** The site has no accounts, so there is no list of authorised learners to let through: course progress is only a record in each person's browser, which anyone can create. Course addresses therefore close for everyone. Launch mode reads that record to say "Your progress is still saved", and never writes or removes it.

**Closing the pages does not switch off the course functions.** The old Supabase functions are still deployed and answer direct requests, as before.

**Someone with the full site already open** keeps using it until they reload.

## Checks

```bash
npm test
```

```bash
node scripts/launch-mode-e2e.mjs
```

The second one builds launch, launch with the optional live comparison, and full versions, then checks them in a browser: the homepage, every kind of course address, an anonymous run through the whole test, six ways the live comparison can fail, and the full site.
