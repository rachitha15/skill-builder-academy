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
/** The whole challenge, then the optional second draft. Returns what was on screen. */
async function complete(page) {
  await title(page, 'Would you send this email?').waitFor();
  await page.getByTestId('draft').getByRole('button', { name: /Finance will confirm/ }).click();
  const caught = await page.getByTestId('feedback').innerText();
  await button(page, 'Fix the brief').click();
  await page.getByRole('radio').nth(1).check();
  await button(page, 'See what changes').click();
  const reply = await page.getByTestId('improved-reply').innerText();
  await button(page, 'Take the prompt').click();
  await title(page, 'Your email prompt').waitFor();
  const prompt = await page.getByLabel('Edit it if you like').inputValue();
  await page.getByRole('button', { name: /Try one more/ }).click();
  await button(page, 'I’m not sure').click();
  const better = await page.getByTestId('better-reply').innerText();
  await button(page, 'Back to my prompt').click();
  await title(page, 'Your email prompt').waitFor();
  return /You caught the risky promise yourself/.test(caught) && /three completed sections or postpone/.test(reply) && /Never invent facts/.test(prompt) && better.length > 80;
}
const SAMPLE = 'Hi Zorblax,\n\nThe kettle order is late. I would rather swap the supplier than wait. Can you say yes by lunch?\n\nPim';
/** From the prompt to a pressed "Send to Groq", with a check just before that nothing has left the page. */
async function personalize(page, backend) {
  await page.getByRole('button', { name: /Train your AI Intern/ }).click();
  await page.getByText('Add your own rules or writing').click();
  await page.getByLabel('A short email you wrote').fill(SAMPLE);
  await page.waitForTimeout(150);
  const quietUntilAsked = backend.length === 0 && (await page.getByText(/go through our server to Groq/).isVisible());
  await button(page, 'Send to Groq and personalize').click();
  return quietUntilAsked;
}

try {
  const launch = await site('launch', { VITE_LAUNCH_MODE: 'reply-test', VITE_REPLY_TEST_STYLE_PROVIDER: '' });
  const live = await site('launch-ai', { VITE_LAUNCH_MODE: 'reply-test', VITE_REPLY_TEST_STYLE_PROVIDER: 'groq' });
  const full = await site('full', { VITE_LAUNCH_MODE: 'full', VITE_REPLY_TEST_STYLE_PROVIDER: '' });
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
    check('anonymous visitor completes the challenge and the second draft from the homepage', await complete(page));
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

  // --- The AI option switched on, first working, then with every kind of failure
  {
    const { context, page, backend, problems } = await open();
    const sent = [];
    const sampleReply = "Hi Maya,\n\nThree sections are ready, but our financial figures don't match Finance's and there's no date for a fix. Would you rather present those three or postpone? I'll update you by 10 AM tomorrow.\n\nThanks,";
    await page.route('**/functions/v1/**', (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ status: 200, json: { provider: 'groq', styleRules: ['Open with the problem.'], instructions: 'x'.repeat(60), sampleReply } });
    });
    await page.goto(`${live.base}/reply-test`);
    const done = await complete(page);
    check('AI option on: the challenge itself still makes no request', done && backend.length === 0, backend.join(' '));
    const quiet = await personalize(page, backend);
    await page.getByText(/written by AI \(Groq\)/).waitFor();
    check('AI option on: nothing is sent until the button that names the provider', quiet && sent.length === 1 && sent[0].samples[0].includes('kettle'));
    check('AI option on: its answer is shown, and the safety rules are kept', (await page.getByTestId('sample-reply').innerText()).includes('no date for a fix') && /Open with the problem[\s\S]*Never send an email without my explicit approval\.$/.test(await page.getByLabel(/Your standing instructions/).inputValue()) && !problems.length, problems.join(' | '));
    await context.close();
  }
  const answer = (over) => ({ provider: 'groq', styleRules: ['Be short.'], instructions: 'x'.repeat(60), sampleReply: 'Hi Maya, three sections are ready.', ...over });
  const failures = {
    'server error': [(route) => route.fulfill({ status: 500, body: 'boom' }), /didn’t give us an answer/],
    'model unavailable': [(route) => route.fulfill({ status: 503, json: { code: 'TEMPORARY_UNAVAILABLE' } }), /didn’t give us an answer/],
    'limit reached (429)': [(route) => route.fulfill({ status: 429, json: { code: 'RATE_LIMITED' } }), /reached its limit/],
    'no connection': [(route) => route.abort(), /didn’t give us an answer/],
    'invalid JSON': [(route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"styleRules": [' }), /didn’t give us an answer/],
    'invented facts': [(route) => route.fulfill({ status: 200, json: answer({ sampleReply: "Hi Maya, three sections are ready but our figures don't match Finance's. Finance will confirm by 10 AM tomorrow. Shall we present?" }) }), /didn’t give us an answer/],
  };
  for (const [name, [handler, message]] of Object.entries(failures)) {
    const { context, page, backend, problems } = await open();
    await page.route('**/functions/v1/**', handler);
    await page.goto(`${live.base}/reply-test`);
    await button(page, 'Just want the prompt? Go straight to it').click();
    await personalize(page, backend);
    const told = await page.getByTestId('style-status').filter({ hasText: message }).waitFor().then(() => true, () => false);
    const kept = (await page.getByLabel(/Your standing instructions/).inputValue()).startsWith('When I ask you to draft an email') && /No AI was used/.test(await page.getByTestId('style-source').innerText());
    check(`${name}: says so, keeps the browser-built instructions`, told && kept && !problems.length, `${told} ${kept} ${problems}`);
    check(`${name}: one request, to the Reply Test's own endpoint`, backend.length === 1 && backend[0].includes(OWN_ENDPOINT), backend.join(' '));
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
      ['/reply-test', 'Would you send this email?'],
    ]) {
      await page.goto(full.base + url);
      const found = await page.getByText(text).first().waitFor().then(() => true, () => false);
      check(`full mode: ${url} is the original page`, found && new URL(page.url()).pathname === address, page.url());
    }
    await context.close();
  }

  // --- Home with text at 200%
  for (const width of [320, 390]) {
    const { context, page } = await open({ viewport: { width, height: 844 } });
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '32px'; }));
    await page.goto(launch.base);
    await title(page, 'AI wrote your email. Would you send it?').waitFor();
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
