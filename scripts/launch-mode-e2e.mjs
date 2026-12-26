// Browser acceptance run for launch mode. Builds and serves its own copies of the site, then cleans up:
//   node scripts/launch-mode-e2e.mjs            (SHOT_DIR=/some/folder saves screenshots)
// Playwright is not a project dependency: use a global install, or `npx playwright install chromium`.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build, createServer, preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const SHOTS = process.env.SHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const work = mkdtempSync(path.join(tmpdir(), 'launch-mode-'));
const servers = [];
let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  ok ? passed++ : failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `: ${detail}`}`);
};

async function site(name, env) {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  const outDir = path.join(work, name);
  try {
    await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } });
    const server = await preview({ logLevel: 'error', build: { outDir }, preview: { host: '127.0.0.1', port: 0 } });
    servers.push(server);
    return { base: `http://127.0.0.1:${server.httpServer.address().port}`, outDir };
  } finally {
    process.env = saved;
  }
}

const COURSE_FUNCTIONS = readdirSync('supabase/functions').filter((d) => !d.startsWith('_') && d !== 'reply-test');
const COURSE_URLS = [
  '/course', '/course/skills', '/course/skills/1', '/course/skills/7', '/course/module/2', '/course/complete',
  '/course/lenny', '/course/lenny/1', '/course/lenny/6', '/course/lenny/complete',
];
const OWN_ENDPOINT = '/functions/v1/reply-test/';

let browser;
async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const backend = [];
  const problems = [];
  page.on('request', (r) => /supabase|anthropic|openai|\/functions\/v1\//.test(r.url()) && backend.push(r.url()));
  page.on('pageerror', (e) => problems.push(e.message));
  return { context, page, backend, problems };
}
const button = (page, name) => page.getByRole('button', { name, exact: true });
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
};
/** Uses the curated example whenever the live service has failed. Returns how often that happened. */
async function past(page, target) {
  const fallback = button(page, 'Use the curated example');
  await target.or(fallback).first().waitFor();
  if (!(await fallback.isVisible())) return 0;
  await fallback.click();
  await target.waitFor();
  return 1;
}
/** From the exercise's first screen to the end of the second situation. */
async function complete(page) {
  let fallbacks = 0;
  const round = async () => {
    fallbacks += await past(page, button(page, 'Make it better'));
    await button(page, 'Make it better').click();
    await page.locator('input[name="decision"]').first().check();
    await button(page, 'Show my improved reply').click();
    fallbacks += await past(page, page.getByTestId('improved-reply'));
    const reply = await page.getByTestId('improved-reply').innerText();
    await button(page, 'Get my writing playbook').click();
    await page.getByTestId('playbook').waitFor();
    return reply;
  };
  await button(page, 'Try the Reply Test').click();
  const first = await round();
  const firstFallbacks = fallbacks;
  await button(page, 'Try it on another situation').click();
  const second = await round();
  return { fallbacks, firstFallbacks, done: first.length > 80 && second.length > 80 && first !== second };
}

try {
  const launch = await site('launch', { VITE_LAUNCH_MODE: 'reply-test', VITE_REPLY_TEST_LIVE: 'false' });
  const live = await site('launch-live', { VITE_LAUNCH_MODE: 'reply-test', VITE_REPLY_TEST_LIVE: 'true' });
  const full = await site('full', { VITE_LAUNCH_MODE: 'full', VITE_REPLY_TEST_LIVE: 'false' });
  browser = await chromium.launch();

  // --- What ships
  const code = readdirSync(path.join(launch.outDir, 'assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(path.join(launch.outDir, 'assets', f), 'utf8')).join('\n');
  const fullCode = readdirSync(path.join(full.outDir, 'assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(path.join(full.outDir, 'assets', f), 'utf8')).join('\n');
  // These names are in the full build, which shows that looking for them works.
  const CALLED = COURSE_FUNCTIONS.filter((f) => fullCode.includes(f));
  check('launch build contains no course function names', CALLED.length >= 6 && !CALLED.some((f) => code.includes(f)), `${CALLED}`);
  for (const file of ['index.html', 'reply-test/index.html']) {
    check(`launch ${file} does not advertise courses`, !/courses|Claude|og-image\.png/i.test(readFileSync(path.join(launch.outDir, file), 'utf8')));
  }
  check('full index.html is the original', /Hands-on AI courses/.test(readFileSync(path.join(full.outDir, 'index.html'), 'utf8')));
  let refused = false;
  await site('typo', { VITE_LAUNCH_MODE: 'replytest' }).catch((e) => { refused = /VITE_LAUNCH_MODE/.test(e.message); });
  check('a misspelt flag stops the build', refused);

  // --- Homepage, then an anonymous run to the end
  {
    const { context, page, backend, problems } = await open();
    await page.goto(launch.base);
    const hrefs = await page.locator('a').evaluateAll((all) => all.map((a) => a.getAttribute('href')));
    check('homepage links only to itself, the Reply Test and the author', hrefs.every((h) => ['/', '/reply-test', 'https://rachithasuresh.com'].includes(h)), hrefs.join(' '));
    check('homepage does not mention courses', !/course|module|playbooks with AI/i.test(await page.locator('body').innerText()));
    await page.getByRole('link', { name: 'Try the Reply Test' }).click();
    await page.waitForURL('**/reply-test');
    const { done, fallbacks } = await complete(page);
    check('anonymous visitor completes both situations from the homepage', done && fallbacks === 0);
    check('that visit made no backend request at all', backend.length === 0, backend.join(' '));
    check('that visit left nothing in localStorage or cookies', (await page.evaluate(() => localStorage.length)) === 0 && (await context.cookies()).length === 0);
    await page.getByRole('link', { name: 'Untutorial home' }).click();
    await page.getByRole('heading', { name: 'AI wrote your email. Would you send it?' }).waitFor();
    check('homepage title is back after leaving the exercise', (await page.title()) === 'Untutorial: would you send the email AI wrote?', await page.title());
    check('no page errors', problems.length === 0, problems.join(' | '));
    await context.close();
  }

  // --- Course addresses, opened directly, by someone with saved progress
  {
    const { context, page, backend, problems } = await open();
    const progress = JSON.stringify({ currentModule: 3, totalXP: 420, modules: [{ id: 1, status: 'completed', userWork: 'mine' }, { id: 2, status: 'in_progress' }] });
    await page.goto(launch.base);
    await page.evaluate((p) => { localStorage.setItem('untutorial-progress', p); localStorage.setItem('untutorial-lenny-progress', p); }, progress);
    for (const url of COURSE_URLS) {
      await page.goto(launch.base + url);
      await page.getByRole('heading', { level: 1, name: 'Courses are coming soon' }).waitFor().then(
        async () => check(`${url} shows coming soon`, new URL(page.url()).pathname === url && (await page.getByText('Your progress is still saved').isVisible())),
        () => check(`${url} shows coming soon`, false),
      );
    }
    const after = await page.evaluate(() => [localStorage.getItem('untutorial-progress'), localStorage.getItem('untutorial-lenny-progress')]);
    check('saved course progress is untouched', after.every((v) => v === progress));
    check('course addresses made no backend request', backend.length === 0, backend.join(' '));
    await page.getByRole('link', { name: 'Try the Reply Test' }).click();
    await page.waitForURL('**/reply-test');
    check('coming soon leads to the Reply Test', problems.length === 0, problems.join(' | '));
    await context.close();
  }

  // --- Live personalisation switched on, with every kind of failure
  const failures = {
    'server error': (route) => route.fulfill({ status: 500, body: 'boom' }),
    'model unavailable': (route) => route.fulfill({ status: 503, json: { code: 'TEMPORARY_UNAVAILABLE', message: 'x' } }),
    'daily cap reached': (route) => route.fulfill({ status: 429, json: { code: 'RATE_LIMITED', message: 'x' } }),
    'no connection': (route) => route.abort(),
    'unusable output': (route) => route.fulfill({ status: 200, json: { mode: 'live', round: { scenario: 'nonsense' } } }),
  };
  for (const [name, handler] of Object.entries(failures)) {
    const { context, page, backend, problems } = await open();
    await page.route('**/functions/v1/**', handler);
    await page.goto(`${live.base}/reply-test`);
    const { done, fallbacks } = await complete(page);
    check(`${name}: curated example takes over and both situations finish`, done && fallbacks > 0 && problems.length === 0, `fallbacks ${fallbacks} ${problems}`);
    check(`${name}: only the Reply Test's own endpoint was called`, backend.length > 0 && backend.every((u) => u.includes(OWN_ENDPOINT)), backend.join(' '));
    await context.close();
  }

  // --- The model answers the first request, then fails on the reply
  {
    const vite = await createServer({ logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' });
    const { curatedRound } = await vite.ssrLoadModule('/src/features/reply-test/service.ts');
    await vite.close();
    const { round } = curatedRound({ roleId: 'general', roundNumber: 1 });
    const { context, page, backend, problems } = await open();
    let replies = 0;
    await page.route('**/functions/v1/**', (route) => {
      if (route.request().url().endsWith('/round')) return route.fulfill({ status: 200, json: { schemaVersion: 1, mode: 'live', round, roundToken: 'v1.a.b', expiresAt: new Date(Date.now() + 3_600_000).toISOString() } });
      replies++;
      return route.fulfill({ status: 503, json: { code: 'TEMPORARY_UNAVAILABLE', message: 'x' } });
    });
    await page.goto(`${live.base}/reply-test`);
    const { done, firstFallbacks } = await complete(page);
    check('model fails at the reply step: curated reply takes over', done && replies > 0 && firstFallbacks === 1 && problems.length === 0, `replies ${replies} fallbacks ${firstFallbacks} ${problems}`);
    check('model fails at the reply step: only its own endpoint was called', backend.length > 0 && backend.every((u) => u.includes(OWN_ENDPOINT)));
    await context.close();
  }

  // --- Turning it off
  {
    const { context, page } = await open();
    await page.goto(full.base);
    check('full mode: homepage links to both courses', (await page.locator('a[href="/course/skills"]').count()) > 0 && (await page.locator('a[href="/course/lenny"]').count()) > 0);
    for (const [url, text, address = url] of [
      ['/', 'Stop watching'],
      ['/course', 'Build Your First Claude Skill', '/course/skills'],
      ['/course/skills', 'Build Your First Claude Skill'],
      ['/course/skills/1', 'Module 1'],
      ['/course/module/1', 'Module 1', '/course/skills/1'],
      ['/course/lenny', 'Build a PM Playbook'],
      ['/survey', 'AI at Work'],
      ['/reply-test', 'Can AI make you better'],
    ]) {
      await page.goto(full.base + url);
      const found = await page.getByText(text).first().waitFor().then(() => true, () => false);
      check(`full mode: ${url} is the original page`, found && new URL(page.url()).pathname === address, page.url());
    }
    await context.close();
  }

  // --- Layout
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1280, 800]]) {
    const { context, page } = await open({ viewport: { width, height }, deviceScaleFactor: SHOTS ? 2 : 1 });
    for (const [name, url] of [['home', '/'], ['coming-soon', '/course/skills/3']]) {
      await page.goto(launch.base + url);
      await page.evaluate(() => document.fonts.ready);
      const issue = await page.evaluate(() => {
        const doc = document.documentElement;
        if (doc.scrollWidth > doc.clientWidth) return 'horizontal overflow';
        const small = [...document.querySelectorAll('a, button')].filter((el) => { const r = el.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; });
        const cta = [...document.querySelectorAll('main a')].find((a) => a.textContent.includes('Try the Reply Test')).getBoundingClientRect();
        return small.length ? `small target: ${small[0].textContent}` : cta.bottom > innerHeight ? 'main button is below the fold' : '';
      });
      check(`${name} at ${width}px: fits, targets are large enough, button visible at once`, !issue, issue);
      await shot(page, `${name}-${width}`);
    }
    await context.close();
  }
} catch (error) {
  check('run finished', false, error.stack);
} finally {
  await browser?.close();
  for (const server of servers) server.httpServer.close();
  rmSync(work, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
