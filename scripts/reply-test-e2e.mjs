// Browser acceptance run for /reply-test with no AI set up. Needs a running site:
//   npm run build && npx vite preview --port 4173
//   BASE_URL=http://localhost:4173 node scripts/reply-test-e2e.mjs
// Playwright is not a project dependency: use a global install, or `npx playwright install chromium`.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const SHOTS = process.env.SHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const WIDTHS = [[320, 568], [375, 667], [390, 844], [430, 932], [1280, 800]];
const GOALS = ['Acknowledge the progress', 'Decide: present the finished sections', 'Tell me more before we decide', 'I’m not sure'];
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `: ${detail}`}`);
};

const browser = await chromium.launch();

async function open({ width = 390, height = 844, scale = 1, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  const problems = [];
  const requests = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource|_vercel/.test(m.text()) && problems.push(m.text()));
  page.on('request', (r) => requests.push(r.url()));
  return { context, page, problems, requests };
}
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const line = (page, name) => page.getByTestId('draft').getByRole('button', { name });
const RISK = /Finance will confirm/;
const title = (page, name) => page.getByRole('heading', { level: 1, name, exact: true });
const TITLES = {
  spot: 'Would you send this email?', brief: 'What do you actually need from your manager?', card: 'Your email prompt',
  style: 'Train your AI Intern', check: 'Would you send this one?', setup: 'Use it on your real email',
};
const at = (page, name) => title(page, TITLES[name]).waitFor().then(() => true, () => false);
const shot = async (page, name) => {
  if (!SHOTS) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
};
async function layout(page, label) {
  const issue = await page.evaluate(() => {
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth) return `horizontal overflow ${doc.scrollWidth} > ${doc.clientWidth}`;
    const small = [...document.querySelectorAll('button, summary, a, label:has(input[type=radio]), select, input[type=text], textarea')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5);
    });
    return small.length ? `small target: ${small[0].textContent}` : '';
  });
  if (issue) check(`${label} layout`, false, issue);
  return !issue;
}
/** The challenge, from its first screen to the prompt. */
async function finish(page, { goal = 1, look = async () => {} } = {}) {
  await look('1-email');
  await line(page, RISK).click();
  await page.getByTestId('feedback').waitFor();
  if (await page.getByTestId('draft').evaluate((el) => el.scrollWidth > el.clientWidth + 1)) check('the explained draft is cut off', false);
  await look('2-revealed');
  await button(page, 'Fix the brief').click();
  await at(page, 'brief');
  await page.getByRole('radio').nth(goal).check();
  await look('3-brief');
  await button(page, 'See what changes').click();
  const reply = await page.getByTestId('improved-reply').innerText();
  await look('4-result');
  await button(page, 'Take the prompt').click();
  await at(page, 'card');
  await look('5-prompt');
  return reply;
}

const sections = [];
const section = (name, run) => sections.push({ name, run });

for (const [width, height] of WIDTHS) section(`width ${width}`, async () => {
  const { context, page, problems, requests } = await open({ width, height, scale: SHOTS ? 2 : 1 });
  const label = `w${width}`;
  let fine = true;
  const look = async (name) => {
    fine = (await layout(page, `${label} ${name}`)) && fine;
    await shot(page, `${label}-${name}`);
  };
  await page.goto(`${BASE}/reply-test`);
  check(`${label}: opens on the email itself`, await at(page, 'spot') && await line(page, RISK).isVisible());
  // Unmarked: no line looks different and no explanation is on the page.
  const before = await page.evaluate(() => ({
    looks: new Set([...document.querySelectorAll('[data-testid=draft] button')].map((b) => { const c = getComputedStyle(b); return [c.color, c.backgroundColor, c.fontWeight, c.borderLeft].join(); })).size,
    hints: /can't promise|Not X, but Y|Rule of three|Grand finale|pile-up/.test(document.body.innerText),
  }));
  check(`${label}: the draft carries no marks or hints`, before.looks === 1 && !before.hints, JSON.stringify(before));
  await finish(page, { look });
  await button(page, /Train your AI Intern/).click();
  await at(page, 'style');
  await page.getByText('Add your own rules or writing').click();
  await look('6-style');
  await button(page, 'Back').click();
  await at(page, 'card');
  await button(page, /Try one more/).click();
  await at(page, 'check');
  await look('7-check');
  await button(page, 'Skip').click();
  await page.getByTestId('better-reply').waitFor();
  await look('8-check-revealed');
  await button(page, 'Back to my prompt').click();
  await at(page, 'card');
  await button(page, /Use it on your real email/).click();
  await at(page, 'setup');
  await look('9-setup');
  check(`${label}: every screen fits, with targets of 44 px or more`, fine);
  check(`${label}: no console errors`, problems.length === 0, problems.join(' | '));
  const origin = new URL(BASE).origin;
  const outside = requests.filter((r) => new URL(r).origin !== origin && !/^(data|blob):|fonts\.(googleapis|gstatic)\.com/.test(r));
  check(`${label}: no request to a model, a backend or anyone else`, outside.length === 0 && !requests.some((r) => /functions\/v1/.test(r)), outside.join(' | '));
  await context.close();
});

section('every goal', async () => {
  const { context, page } = await open();
  await page.goto(`${BASE}/reply-test`);
  await line(page, /Three of the four/).click();
  await button(page, 'Fix the brief').click();
  const seen = new Set();
  let safe = true;
  for (let i = 0; i < GOALS.length; i++) {
    await page.getByRole('radio').nth(i).check();
    await button(page, 'See what changes').click();
    const reply = await page.getByTestId('improved-reply').innerText();
    seen.add(reply);
    safe = safe && /10 AM/.test(reply) && !/Finance will|will be ready/.test(reply) && !/You caught/.test(await page.locator('main').innerText());
    await button(page, 'Back').click();
    await at(page, 'brief');
  }
  check('four goals give four replies, none promising for Finance, none crediting a catch', seen.size === 4 && safe);
  await context.close();
});

section('refresh and history', async () => {
  const { context, page } = await open();
  await page.goto(`${BASE}/survey`);
  await page.goto(`${BASE}/reply-test`);
  await finish(page);
  await button(page, /Train your AI Intern/).click();
  await at(page, 'style');
  await page.reload();
  check('refresh keeps the same optional screen', await at(page, 'style'));
  await page.goBack();
  check('browser Back from an extra returns to the prompt', await at(page, 'card'));
  await button(page, /Try one more/).click();
  await at(page, 'check');
  await button(page, 'Skip').click();
  await button(page, 'Back to my prompt').click();
  await at(page, 'card');
  await page.goBack();
  const result = await page.getByTestId('improved-reply').waitFor().then(() => true, () => false);
  await page.goBack();
  const brief = (await at(page, 'brief')) && (await page.getByRole('radio').nth(1).isChecked());
  await page.goBack();
  const email = (await at(page, 'spot')) && (await page.getByTestId('feedback').isVisible());
  check('then one step at a time: result, brief with the choice kept, email with the answer kept', result && brief && email, `${result} ${brief} ${email}`);
  await page.goForward();
  await page.goForward();
  check('browser Forward returns to the result', await page.getByTestId('improved-reply').waitFor().then(() => true, () => false));
  await page.evaluate(() => window.scrollTo(0, 500));
  await button(page, 'Start over').click();
  await at(page, 'spot');
  const clean = !(await page.getByTestId('feedback').count());
  await page.waitForTimeout(400);
  const top = await page.evaluate(() => [scrollY, document.activeElement?.hasAttribute('data-screen-heading')]);
  check('Start over shows the email from its top, with focus on the heading', top[0] === 0 && top[1], String(top));
  await page.goBack();
  check('after Start over, one Back press leaves the page', clean && page.url().endsWith('/survey'), page.url());

  await page.goto(`${BASE}/reply-test`);
  await at(page, 'spot');
  await button(page, /Just want the prompt/).click();
  await at(page, 'card');
  await page.goBack();
  check('the way to the prompt is still on the page after going Back', await button(page, /Just want the prompt/).isVisible());
  check('Back from a skipped-to prompt returns to the unanswered email', (await at(page, 'spot')) && (await line(page, RISK).isVisible()));
  await page.goForward();
  check('and Forward returns to the prompt', await at(page, 'card'));
  await context.close();
});

section('instant Back', async () => {
  const { context, page } = await open();
  // Back at the very moment the new step appears, before the browser has even painted it.
  await page.goto(`${BASE}/reply-test`);
  await line(page, RISK).click();
  await button(page, 'Fix the brief').click();
  await page.getByRole('radio').first().check();
  const pressBackOn = (selector) => page.evaluate((target) => {
    window.pressedBack = false;
    const watcher = new MutationObserver(() => {
      if (!document.querySelector(target)) return;
      watcher.disconnect();
      window.pressedBack = true;
      history.back();
    });
    watcher.observe(document.body, { childList: true, subtree: true });
  }, selector);
  await pressBackOn('[data-testid="improved-reply"]');
  await button(page, 'See what changes').click();
  await page.waitForFunction(() => window.pressedBack);
  await page.waitForTimeout(500);
  check('Back at the instant a step appears still moves one step', await title(page, TITLES.brief).isVisible());
  await button(page, 'See what changes').click();
  await button(page, 'Take the prompt').click();
  await at(page, 'card');
  await page.waitForTimeout(500);
  await pressBackOn('[data-testid="sample-reply"]');
  await button(page, /Train your AI Intern/).click();
  await page.waitForFunction(() => window.pressedBack);
  await page.waitForTimeout(500);
  check('the same on an optional screen', await title(page, TITLES.card).isVisible());
  await context.close();
});

section('double tap', async () => {
  // Two taps in the same spot must never answer or skip something on the next screen.
  for (const [width, height] of [[390, 844], [667, 375], [844, 390]]) {
    const { context, page } = await open({ width, height, hasTouch: true, isMobile: true });
    const twice = async (target) => {
      await target.scrollIntoViewIfNeeded();
      const box = await target.boundingBox();
      for (let i = 0; i < 2; i++) {
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForTimeout(150);
      }
      await page.waitForTimeout(500);
    };
    await page.goto(`${BASE}/reply-test`);
    await at(page, 'spot');
    const seen = [];
    await twice(button(page, 'Skip'));
    seen.push(await title(page, TITLES.spot).isVisible());
    await twice(button(page, 'Fix the brief'));
    seen.push((await title(page, TITLES.brief).isVisible()) && (await page.getByRole('radio', { checked: true }).count()) === 0);
    await page.getByRole('radio').first().check();
    await twice(button(page, 'See what changes'));
    seen.push(await page.getByTestId('improved-reply').isVisible());
    await twice(button(page, 'Take the prompt'));
    seen.push((await title(page, TITLES.card).isVisible()) && (await button(page, 'Copy the prompt').isVisible()));
    await twice(button(page, /Try one more/));
    seen.push((await title(page, TITLES.check).isVisible()) && !(await page.getByTestId('feedback').count()));
    check(`${width}x${height}: a double tap never answers or skips anything`, seen.every(Boolean), seen.join(' '));
    await context.close();
  }
});

section('enlarged text, landscape and high contrast', async () => {
  for (const width of [320, 390]) {
    const { context, page } = await open({ width, height: 844 });
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '32px'; }));
    await page.goto(`${BASE}/reply-test`);
    await at(page, 'spot');
    let fine = true;
    const look = async (name) => { fine = (await layout(page, `200% ${name} ${width}`)) && fine; };
    await finish(page, { look });
    for (const [name, screen] of [[/Train your AI Intern/, 'style'], [/Try one more/, 'check'], [/Use it on your real email/, 'setup']]) {
      await button(page, name).click();
      await at(page, screen);
      await look(screen);
      await button(page, 'Back').click();
      await at(page, 'card');
    }
    check(`text at 200% fits a ${width}px phone`, fine);
    await context.close();
  }
  const contrast = await open({ forcedColors: 'active' });
  await contrast.page.goto(`${BASE}/reply-test`);
  await line(contrast.page, RISK).click();
  await button(contrast.page, 'Fix the brief').click();
  await contrast.page.getByRole('radio').first().check();
  const [fill, back] = await contrast.page.locator('label:has(input:checked) span span').first().evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(document.body).backgroundColor]);
  check('high contrast mode shows which option is selected', fill !== back && fill !== 'rgba(0, 0, 0, 0)', `${fill} on ${back}`);
  await contrast.context.close();
});

section('keyboard', async () => {
  // Keyboard only: Tab to controls, Space on radios, Enter on buttons.
  const { context, page } = await open({ width: 320, height: 568, reducedMotion: 'reduce' });
  await page.goto(`${BASE}/reply-test`);
  await at(page, 'spot');
  const hidden = [];
  const tabTo = async (match) => {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const { found, issue } = await page.evaluate((m) => {
        const el = document.activeElement;
        const bar = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).position === 'sticky');
        const inPage = el !== document.body && bar && !bar.contains(el);
        const behind = inPage && el.getBoundingClientRect().height < 300 && el.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 1;
        return { found: el.getAttribute('name') === m || (el.textContent ?? '').trim().includes(m) && el.matches('button, a, summary'), issue: behind ? (el.textContent ?? '').trim().slice(0, 30) : '' };
      }, match);
      if (issue) hidden.push(issue);
      if (found) return true;
    }
    return false;
  };
  const onHeading = () => page.evaluate(() => document.activeElement?.hasAttribute('data-screen-heading'));
  let ok = await tabTo('Finance will confirm');
  await page.keyboard.press('Enter');
  await page.getByTestId('feedback').waitFor();
  ok = ok && (await page.evaluate(() => !!document.activeElement?.querySelector('[data-testid=feedback]')));
  ok = (await tabTo('Fix the brief')) && ok;
  await page.keyboard.press('Enter');
  ok = (await at(page, 'brief')) && (await onHeading()) && ok;
  ok = (await tabTo('goal')) && ok;
  await page.keyboard.press('ArrowDown');
  ok = (await tabTo('See what changes')) && ok;
  await page.keyboard.press('Enter');
  await page.getByTestId('improved-reply').waitFor();
  ok = (await onHeading()) && (await tabTo('Take the prompt')) && ok;
  await page.keyboard.press('Enter');
  ok = (await at(page, 'card')) && (await onHeading()) && (await tabTo('Copy the prompt')) && ok;
  check('keyboard only, at 320 px: email to prompt, with focus on each new heading', ok);
  check('keyboard focus is never behind the action bar', hidden.length === 0, hidden.join(' | '));
  await button(page, /Try one more/).click();
  await at(page, 'check');
  await button(page, 'Skip').click();
  await page.getByLabel('Try a different job').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const kept = (await page.getByLabel('Try a different job').inputValue()) === 'ops-stock' && (await page.getByTestId('better-reply').isVisible());
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.getByText('Dana, your operations manager').waitFor();
  check('the job list can be browsed by keyboard before choosing', kept && !(await page.getByTestId('feedback').count()));
  await context.close();
});

section('copying', async () => {
  const { context, page } = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await page.goto(`${BASE}/reply-test`);
  await finish(page);
  await page.getByLabel('Edit it if you like').press('Control+End');
  await page.keyboard.type(' EDITED');
  await button(page, 'Copy the prompt').click();
  await button(page, 'Copied').waitFor();
  const prompt = await clipboard();
  check('copies the prompt, edits included', prompt.startsWith('Help me write an email.') && prompt.endsWith(' EDITED'));
  await button(page, /Train your AI Intern/).click();
  await page.getByRole('radio', { name: 'Formal' }).check();
  await button(page, 'Copy my instructions').click();
  await button(page, 'Copied').waitFor();
  const mine = await clipboard();
  check('copies personal instructions that hold no fictional facts', /^When I ask you to draft an email/.test(mine) && /formal/i.test(mine) && !/Maya|Finance/.test(mine) && mine.length <= 1500);
  await button(page, 'Back').click();
  await button(page, /Use it on your real email/).click();
  await button(page, 'Copy my standing instructions').click();
  await button(page, 'Copied').waitFor();
  check('the setup guide copies the same instructions', (await clipboard()) === mine);
  await context.close();

  for (const [name, legacy] of [['older copy command', true], ['nothing', false]]) {
    const blocked = await open();
    await blocked.page.addInitScript((works) => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
      if (!works) document.execCommand = () => false;
    }, legacy);
    await blocked.page.goto(`${BASE}/reply-test`);
    await finish(blocked.page);
    await button(blocked.page, 'Copy the prompt').click();
    if (legacy) {
      check(`clipboard blocked, ${name} works: still copies`, await button(blocked.page, 'Copied').waitFor().then(() => true, () => false));
    } else {
      await blocked.page.getByText('Your browser blocked copying').waitFor();
      const selected = await blocked.page.evaluate(() => { const b = document.activeElement; return b.value?.slice(b.selectionStart, b.selectionEnd); });
      check('clipboard blocked entirely: selects the prompt and says so', !!selected?.startsWith('Help me write an email.') && selected.length > 500);
      await button(blocked.page, /Use it on your real email/).click();
      await button(blocked.page, 'Copy the starter instructions').click();
      await blocked.page.getByText('Your browser blocked copying').waitFor();
      const shown = await blocked.page.evaluate(() => { const r = getSelection().getRangeAt(0).getBoundingClientRect(); return [String(getSelection()).slice(0, 14), r.width, r.height]; });
      const note = await blocked.page.getByText('Your browser blocked copying').boundingBox();
      const screenHeight = blocked.page.viewportSize().height;
      check('clipboard blocked entirely: the message about it is on screen', note.y > 0 && note.y + note.height < screenHeight - 60, `${note.y} of ${screenHeight}`);
      check('clipboard blocked entirely: the setup guide opens the text it selects', shown[0] === 'When I ask you' && shown[1] > 200 && shown[2] > 200, String(shown));
    }
    await blocked.context.close();
  }
});

section('text boxes keep their place', async () => {
  const { context, page } = await open({ hasTouch: true, isMobile: true });
  await page.goto(`${BASE}/reply-test`);
  await finish(page);
  await page.waitForTimeout(500);
  const moves = [];
  const y = () => page.evaluate(() => Math.round(scrollY));
  await page.touchscreen.tap(195, 500);
  await page.waitForTimeout(150);
  moves.push(await y());
  await button(page, /Train your AI Intern/).click();
  await at(page, 'style');
  await page.waitForTimeout(500);
  await page.evaluate(() => { const b = document.querySelector('#instructions').getBoundingClientRect(); window.scrollTo(0, b.top + scrollY - 200); });
  const before = await y();
  await page.touchscreen.tap(195, 400);
  await page.waitForTimeout(150);
  moves.push((await y()) - before);
  await page.keyboard.type('x');
  await page.waitForTimeout(150);
  moves.push((await y()) - before);
  check('tapping or typing in a long text box never jumps the page', moves.every((m) => Math.abs(m) < 5), moves.join(' '));
  await context.close();
});

section('scrolling on other pages', async () => {
  const { context, page } = await open();
  const y = () => page.evaluate(() => Math.round(scrollY));
  const launch = 'AI wrote your email. Would you send it?';
  await page.goto(BASE);
  if (!(await page.getByRole('heading', { name: launch }).count())) { await context.close(); return; }
  const start = page.getByRole('link', { name: /Try the Reply Test|Start/ }).first();
  await page.evaluate(() => window.scrollTo(0, 300));
  const scrolled = await y();
  await start.evaluate((el) => el.click());
  await at(page, 'spot');
  await page.goBack();
  await page.getByRole('heading', { name: launch }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 300));
  await start.evaluate((el) => el.click());
  await at(page, 'spot');
  const again = await y();
  await page.reload();
  await at(page, 'spot');
  await page.goBack();
  await page.getByRole('heading', { name: launch }).waitFor();
  const setting = await page.evaluate(() => history.scrollRestoration);
  check('the test opens at its top from a scrolled page, and leaves other pages their scrolling', scrolled > 100 && again === 0 && setting === 'auto', `${scrolled} ${again} ${setting}`);
  await context.close();
});

section('failed page download', async () => {
  const { context, page } = await open();
  await page.route(/ReplyTest-.*\.js/, (route) => route.abort());
  await page.goto(`${BASE}/reply-test`);
  check('a failed download offers a reload, not a blank page', await page.getByRole('button', { name: 'Reload' }).waitFor().then(() => true, () => false));
  await context.close();
});

section('storage blocked', async () => {
  const { context, page, problems } = await open();
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('blocked'); } }));
  await page.goto(`${BASE}/reply-test`);
  await finish(page);
  check('works with session storage blocked', problems.length === 0, problems.join(' | '));
  await context.close();
});

section('typed text', async () => {
  const { context, page } = await open();
  await page.goto(`${BASE}/reply-test`);
  await finish(page);
  await button(page, /Train your AI Intern/).click();
  await page.getByText('Add your own rules or writing').click();
  await page.getByLabel('A short email you wrote').fill('Hi Zorblax,\nThe kettle is late. Can you order another?\nPim');
  await page.waitForTimeout(200);
  const stored = await page.evaluate(() => JSON.stringify([{ ...sessionStorage }, { ...localStorage }, location.href, history.state]));
  check('a pasted example is never stored', !/Zorblax|kettle/.test(stored) && /answer/.test(stored));
  await page.reload();
  await at(page, 'style');
  check('and a refresh clears it', !(await page.locator('main').innerText()).includes('sentence length'));
  await context.close();
});

section('page metadata', async () => {
  const { context, page, problems } = await open();
  await page.goto(`${BASE}/reply-test`);
  await page.waitForFunction(() => document.title.startsWith('The Reply Test'));
  const noindex = await page.locator('meta[name="robots"]').getAttribute('content');
  await page.getByRole('link', { name: 'Untutorial home' }).click();
  await page.waitForFunction(() => document.title.startsWith('Untutorial'));
  check('page title and noindex apply to /reply-test only', noindex === 'noindex' && (await page.locator('meta[name="robots"]').count()) === 0);
  check('page metadata: no page errors', problems.length === 0, problems.join(' | '));
  await context.close();
});

// Each section has its own browser context, so a few can run side by side.
const queue = [...sections];
await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 4) }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    await next.run().catch((error) => check(`${next.name}: ran to the end`, false, error.message.split('\n')[0]));
  }
}));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
