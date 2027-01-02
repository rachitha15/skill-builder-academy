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
const title = (page, name) => page.getByRole('heading', { level: 1, name, exact: true });
const LIVE = /AI write both/;
async function toPayoff(page) {
  await title(page, 'Meet your AI intern').waitFor();
  await button(page, 'Give your intern feedback').click();
  await button(page, 'Lead with the actual status').click();
  await button(page, 'Make it shorter').click();
  const rewrite = await page.getByTestId('draft').innerText();
  await button(page, 'Give it a new email').click();
  await title(page, 'Your intern remembered').waitFor();
  return rewrite;
}
/** The whole exercise. True if what was on screen was right. */
async function complete(page) {
  const rewrite = await toPayoff(page);
  const mine = await page.getByTestId('draft-with').innerText();
  await button(page, 'With feedback').click();
  await button(page, 'Get my instructions').click();
  await title(page, 'Take your intern with you').waitFor();
  const card = await page.getByTestId('card').innerText();
  return /^Hi Maya,\s+The report is not finished yet/.test(rewrite) && /^Hi Daniel,\s+Only 12 of the 20 laptops/.test(mine) && /Lead with the actual status[^]*Keep it short[^]*Never invent facts/.test(card);
}

try {
  const launch = await site('launch', { VITE_LAUNCH_MODE: 'reply-test', VITE_REPLY_TEST_LIVE_PROVIDER: '' });
  const live = await site('launch-ai', { VITE_LAUNCH_MODE: 'reply-test', VITE_REPLY_TEST_LIVE_PROVIDER: 'groq' });
  const full = await site('full', { VITE_LAUNCH_MODE: 'full', VITE_REPLY_TEST_LIVE_PROVIDER: '' });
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
  // Challenge #2 is a private preview: Vercel's production builds must not contain it.
  const shipped = (outDir) => readdirSync(outDir, { recursive: true }).filter((f) => /\.(js|css|html)$/.test(f)).map((f) => f + readFileSync(path.join(outDir, f), 'utf8')).join('\n');
  const live2 = await site('production', { VITE_LAUNCH_MODE: 'reply-test', VERCEL_ENV: 'production' });
  check('a production build leaves out the Briefing Test, and a preview has it', !/briefing.?test/i.test(shipped(live2.outDir)) && /briefing-test/.test(shipped(launch.outDir)));

  // --- Homepage, then an anonymous run to the end
  {
    const { context, page, backend, problems } = await open();
    await page.goto(launch.base);
    const hrefs = await page.locator('a').evaluateAll((all) => all.map((a) => a.getAttribute('href')));
    check('homepage links only to itself, the Reply Test, the author and the three surveys', hrefs.every((h) => ['/', '/reply-test', 'https://rachithasuresh.com'].includes(h) || /^https:\/\/(www\.omnicalculator\.com|www-cms\.pipedriveassets\.com|preply\.com)\//.test(h)), hrefs.join(' '));
    check('homepage does not mention courses', !/course|module|playbooks with AI/i.test(await page.locator('body').innerText()));
    await page.getByRole('link', { name: 'Or try Challenge #1 without joining' }).click();
    await page.waitForURL('**/reply-test');
    check('anonymous visitor completes the exercise from the homepage', await complete(page));
    check('that visit made no backend request at all', backend.length === 0, backend.join(' '));
    check('that visit left nothing in localStorage or cookies', (await page.evaluate(() => localStorage.length)) === 0 && (await context.cookies()).length === 0);
    await page.getByRole('link', { name: 'Untutorial home' }).click();
    await page.getByRole('heading', { name: 'Join my 90-day AI challenge' }).waitFor();
    check('homepage title is back after leaving the exercise', (await page.title()) === 'Join my 90-day AI challenge | Untutorial', await page.title());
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
    await page.getByRole('link', { name: 'Join the challenge' }).click();
    await title(page, 'Join my 90-day AI challenge').waitFor();
    check('coming soon leads to joining the challenge', problems.length === 0, problems.join(' | '));
    await context.close();
  }

  // --- The live option switched on, first working, then with every kind of failure
  const pair = {
    provider: 'groq',
    without: 'Dear Daniel,\n\nThank you for the delivery today. We ordered 20 laptops, and 12 arrived. Please confirm a delivery date for the other 8 by 3 PM on Thursday, as our new hires start on Monday.\n\nKind regards,',
    with: 'Hi Daniel,\n\n8 of our 20 laptops are missing; 12 arrived today. Can you confirm a delivery date by 3 PM on Thursday? New hires start on Monday.\n\nThanks,',
  };
  {
    const { context, page, backend, problems } = await open();
    const sent = [];
    await page.route('**/functions/v1/**', (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ status: 200, json: pair });
    });
    await page.goto(`${live.base}/reply-test`);
    await toPayoff(page);
    await page.waitForTimeout(150);
    const quiet = backend.length === 0 && (await page.getByText(/your choices to Groq/).isVisible());
    await page.getByRole('button', { name: LIVE }).click();
    await page.getByText(/just written by Groq/).waitFor();
    check('live option: nothing is sent until the button that names the provider', quiet && sent.length === 1);
    check('live option: only the choices are sent', JSON.stringify(Object.keys(sent[0]).sort()) === '["preferences","provider","sessionId"]' && sent[0].preferences.join() === 'status,short', JSON.stringify(sent[0]));
    check('live option: both new drafts are shown', (await page.getByTestId('draft-with').innerText()).startsWith('Hi Daniel,\n\n8 of our 20') && (await page.getByTestId('draft-without').innerText()).startsWith('Dear Daniel') && !problems.length, problems.join(' | '));
    await context.close();
    const other = await open();
    await other.page.goto(`${live.base}/reply-test`);
    check('live option: the exercise itself never needs it', (await complete(other.page)) && other.backend.length === 0, other.backend.join(' '));
    await other.context.close();
  }
  const failures = {
    'server error': [(route) => route.fulfill({ status: 500, body: 'boom' }), /didn’t give a usable answer/],
    'model unavailable': [(route) => route.fulfill({ status: 503, json: { code: 'TEMPORARY_UNAVAILABLE' } }), /didn’t give a usable answer/],
    'limit reached (429)': [(route) => route.fulfill({ status: 429, json: { code: 'RATE_LIMITED' } }), /reached its limit/],
    'no connection': [(route) => route.abort(), /didn’t give a usable answer/],
    'invalid JSON': [(route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"without": [' }), /didn’t give a usable answer/],
    'invented facts': [(route) => route.fulfill({ status: 200, json: { ...pair, with: pair.with.replace('Thursday', 'Friday') } }), /didn’t give a usable answer/],
  };
  await Promise.all(Object.entries(failures).map(async ([name, [handler, message]]) => {
    const { context, page, backend, problems } = await open();
    await page.route('**/functions/v1/**', handler);
    await page.goto(`${live.base}/reply-test`);
    await toPayoff(page);
    await page.getByRole('button', { name: LIVE }).click();
    const told = await page.getByTestId('live-status').filter({ hasText: message }).waitFor().then(() => true, () => false);
    const kept = /^Hi Daniel,\s+Only 12 of the 20 laptops/.test(await page.getByTestId('draft-with').innerText()) && (await page.getByText('No live AI').isVisible());
    await button(page, 'With feedback').click();
    await button(page, 'Get my instructions').click();
    const on = await title(page, 'Take your intern with you').waitFor().then(() => true, () => false);
    check(`${name}: says so, keeps the written examples and lets the learner go on`, told && kept && on && !problems.length, `${told} ${kept} ${on} ${problems}`);
    check(`${name}: one request, to the Reply Test's own endpoint`, backend.length === 1 && backend[0].includes(OWN_ENDPOINT), backend.join(' '));
    await context.close();
  }));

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
      ['/course/complete', 'You built your first Claude Skill'],
      ['/course/lenny', 'Build a PM Playbook'],
      ['/course/lenny/1', 'Build a PM Playbook', '/course/lenny'],
      ['/course/lenny/complete', 'You built your first AI playbook'],
      ['/survey', 'AI at Work'],
      ['/reply-test', 'Meet your AI intern'],
    ]) {
      await page.goto(full.base + url);
      const found = await page.getByText(text).first().waitFor().then(() => true, () => false);
      check(`full mode: ${url} is the original page`, found && new URL(page.url()).pathname === address, page.url());
    }
    await context.close();
  }

  // --- A failed download must not trap the visitor
  {
    const { context, page } = await open();
    await page.route(/ReplyTest-.*\.js/, (route) => route.abort());
    await page.goto(launch.base);
    await page.getByRole('link', { name: 'Or try Challenge #1 without joining' }).click();
    const told = await page.getByRole('button', { name: 'Reload' }).waitFor().then(() => true, () => false);
    await page.goBack();
    check('Back from a failed download shows the homepage again', told && (await title(page, 'Join my 90-day AI challenge').waitFor().then(() => true, () => false)));
    await context.close();
  }

  // --- Home with text at 200%
  for (const width of [320, 390]) {
    const { context, page } = await open({ viewport: { width, height: 844 } });
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '32px'; }));
    await page.goto(launch.base);
    await title(page, 'Join my 90-day AI challenge').waitFor();
    check(`home at ${width}px fits with text at 200%`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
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
        // On the smallest phones the email box is in view and its button just below.
        const cta = (document.querySelector(innerHeight < 600 ? 'main input[name=email]' : 'main button[type=submit]') ?? [...document.querySelectorAll('main a')].find((a) => a.textContent.includes('Join the challenge'))).getBoundingClientRect();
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
