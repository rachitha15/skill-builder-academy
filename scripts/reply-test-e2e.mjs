// Browser acceptance run for /reply-test with no live AI set up. Needs a running site:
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
const LABELS = { status: 'Lead with the actual status', short: 'Make it shorter', plain: 'Sound less corporate', formal: 'Keep it professional' };
const AS_IS = 'I’m happy with this version';
const PREFER_FIRST = 'I prefer the first draft';
const KEYS = Object.keys(LABELS);
const COMBINATIONS = [[], ...KEYS.map((k) => [k]), ...KEYS.flatMap((a, i) => KEYS.slice(i + 1).map((b) => [a, b]))];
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
const title = (page, name) => page.getByRole('heading', { level: 1, name, exact: true });
const TITLES = {
  meet: 'Meet your AI intern', feedback: 'What would you change before sending this?', payoff: 'Your intern remembered',
  kept: 'What one instruction can do', card: 'Take your intern with you',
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
    const small = [...document.querySelectorAll('button, summary, a, label:has(input[type=radio]), select, input:not([type=radio]):not([type=checkbox]):not([tabindex="-1"]), textarea')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5);
    });
    return small.length ? `small target: ${small[0].textContent}` : '';
  });
  if (issue) check(`${label} layout`, false, issue);
  return !issue;
}
/** The whole flow, by taps only. Returns the drafts that were on screen. */
async function finish(page, { picks = ['status', 'short'], look = async () => {} } = {}) {
  await at(page, 'meet');
  await look('1-meet');
  const first = await page.getByTestId('draft').innerText();
  await button(page, 'Give your intern feedback').click();
  await at(page, 'feedback');
  await look('2-ask');
  for (const p of picks) await button(page, LABELS[p]).click();
  if (!picks.length) await button(page, AS_IS).click();
  const rewrite = await page.getByTestId('draft').innerText();
  await look('3-feedback');
  await button(page, 'Give it a new email').click();
  await at(page, picks.length ? 'payoff' : 'kept');
  const mine = await page.getByTestId('draft-with').innerText();
  const usual = await page.getByTestId('draft-without').innerText();
  await look('4-payoff');
  await page.getByRole('group', { name: 'Which would you send?' }).getByRole('button').first().click();
  await look('5-voted');
  await button(page, 'Get my instructions').click();
  await at(page, 'card');
  await look('6-card');
  return { first, rewrite, mine, usual, card: await page.getByTestId('card').innerText() };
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
  await finish(page, { look });
  for (const summary of await page.locator('summary').all()) await summary.click();
  await look('7-guides');
  check(`${label}: every screen fits, with targets of 44 px or more`, fine);
  check(`${label}: no console errors`, problems.length === 0, problems.join(' | '));
  const origin = new URL(BASE).origin;
  const outside = requests.filter((r) => new URL(r).origin !== origin && !/^(data|blob):|fonts\.(googleapis|gstatic)\.com/.test(r));
  check(`${label}: no request to a model, a backend or anyone else`, outside.length === 0 && !requests.some((r) => /functions\/v1/.test(r)), outside.join(' | '));
  await context.close();
});

section('every set of choices', async () => {
  const { context, page } = await open();
  const rewrites = new Set();
  const seconds = new Set();
  const cards = new Set();
  let facts = true;
  let saved = true;
  for (const picks of COMBINATIONS) {
    await page.goto(`${BASE}/survey`);
    await page.evaluate(() => sessionStorage.clear());
    await page.goto(`${BASE}/reply-test`);
    const { first, rewrite, mine, usual, card } = await finish(page, { picks });
    rewrites.add(rewrite);
    seconds.add(mine);
    cards.add(card);
    for (const text of [first, rewrite]) facts = facts && /three/i.test(text) && /Finance numbers/.test(text) && /10 AM tomorrow/.test(text) && !/Finance (?:will|expects)/.test(text);
    for (const text of [mine, usual]) facts = facts && ['20', '12', '8', 'Monday', '3 PM on Thursday'].every((f) => text.includes(f)) && !/Maya|Finance/.test(text);
    saved = saved && /RULES FOR EVERY EMAIL/.test(card) && /Never invent facts/.test(card) && /Goal: /.test(card) && !/Maya|Daniel/.test(card);
  }
  check('11 sets of choices give 11 different first emails', rewrites.size === 11, String(rewrites.size));
  // Keeping the draft shows the status example, so those two match.
  check('10 different second emails, and 11 different cards', seconds.size === 10 && cards.size === 11, `${seconds.size} ${cards.size}`);
  check('every draft on screen keeps its facts', facts);
  check('every card has the rules and the brief, and nothing from the examples', saved);
  await context.close();
});

section('choosing', async () => {
  const { context, page } = await open({ width: 375, height: 667 });
  await page.goto(`${BASE}/reply-test`);
  await button(page, 'Give your intern feedback').click();
  await button(page, LABELS.status).click();
  await button(page, LABELS.short).click();
  const two = await page.getByTestId('draft').innerText();
  await button(page, LABELS.plain).click();
  check('a third choice changes nothing and says why', (await page.getByTestId('draft').innerText()) === two && (await page.getByText('Two notes is my limit').isVisible()));
  await context.close();
});

section('seeing the change', async () => {
  // The point of the second screen. On short screens the draft starts below the fold.
  await Promise.all([[390, 844], [390, 664], [375, 667], [360, 640], [320, 568], [844, 390]].map(async ([width, height]) => {
    const { context, page } = await open({ width, height, hasTouch: true, isMobile: true });
    await page.goto(`${BASE}/reply-test`);
    await button(page, 'Give your intern feedback').click();
    await page.waitForTimeout(500);
    const lines = {};
    for (const key of KEYS) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await button(page, LABELS[key]).click();
      await page.waitForTimeout(1_300);
      // Whole lines of the new text that are above the bar: marked ones, or any if words were only cut.
      lines[key] = await page.evaluate(() => {
        const bar = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).position === 'sticky');
        const limit = bar ? bar.getBoundingClientRect().top : innerHeight;
        const marks = [...document.querySelectorAll('[data-testid=draft] mark')];
        const whole = document.createRange();
        whole.selectNodeContents(document.querySelector('[data-testid=draft]'));
        return (marks.length ? marks : [whole]).flatMap((el) => [...el.getClientRects()]).filter((r) => r.width && r.top >= 0 && r.bottom <= limit).length;
      });
      await button(page, LABELS[key]).click();
    }
    check(`${width}x${height}: the change is on screen right after every choice`, Object.values(lines).every((n) => n > 0), JSON.stringify(lines));
    await context.close();
  }));
});

section('quick taps', async () => {
  // Two taps at fixed places, the way a thumb does it. The page may scroll after the first.
  await Promise.all([[375, 553], [360, 640], [320, 568], [667, 375]].map(async ([width, height]) => {
    const { context, page } = await open({ width, height, hasTouch: true, isMobile: true });
    await page.goto(`${BASE}/reply-test`);
    await button(page, 'Give your intern feedback').click();
    await page.waitForTimeout(500);
    const wrong = [];
    for (const gap of [200, 400, 650, 850]) {
      for (const [a, b] of [['status', 'short'], ['short', 'formal']]) {
        const spots = [];
        for (const key of [a, b]) {
          const box = await button(page, LABELS[key]).boundingBox();
          spots.push([box.x + box.width / 2, box.y + box.height / 2]);
        }
        await page.touchscreen.tap(...spots[0]);
        await page.waitForTimeout(gap);
        await page.touchscreen.tap(...spots[1]);
        await page.waitForTimeout(100);
        const on = await page.locator('[aria-pressed=true]').allInnerTexts();
        // A tap while the page moves may be ignored, but must never pick something else.
        if (!on.includes(LABELS[a]) || on.some((t) => t !== LABELS[a] && t !== LABELS[b])) wrong.push(`${gap}: ${on}`);
        if (gap <= 400 && on.length !== 2) wrong.push(`${gap}: lost a tap`);
        for (const key of [a, b]) if (on.includes(LABELS[key])) await button(page, LABELS[key]).click();
        await page.waitForTimeout(1_200);
        await page.evaluate(() => window.scrollTo(0, 0));
      }
    }
    check(`${width}x${height}: a quick second tap never picks the wrong thing`, wrong.length === 0, wrong.join(' | '));
    for (const key of ['status', 'short']) await button(page, LABELS[key]).click();
    await page.waitForTimeout(1_300);
    await button(page, LABELS.plain).click();
    await page.waitForTimeout(800);
    const box = await page.getByText('Two notes is my limit').boundingBox();
    check(`${width}x${height}: a refused third choice explains itself on screen`, box.y >= 0 && box.y + box.height <= height, String(box.y));
    await context.close();
  }));
});

section('refresh and history', async () => {
  const { context, page } = await open();
  await page.goto(`${BASE}/survey`);
  await page.goto(`${BASE}/reply-test`);
  const { mine } = await finish(page);
  await page.reload();
  check('refresh keeps the card', await at(page, 'card'));
  await page.goBack();
  const payoff = (await at(page, 'payoff')) && (await page.getByTestId('draft-with').innerText()) === mine;
  await page.reload();
  const again = await at(page, 'payoff');
  await page.goBack();
  const feedback = (await at(page, 'feedback')) && (await button(page, LABELS.short).getAttribute('aria-pressed')) === 'true';
  await page.goBack();
  const meet = await at(page, 'meet');
  check('Back goes one step at a time and keeps the choices', payoff && again && feedback && meet, `${payoff} ${again} ${feedback} ${meet}`);
  await page.goForward();
  await page.goForward();
  check('Forward returns to the second email', await at(page, 'payoff'));
  // Changing the feedback changes everything after it.
  await page.goBack();
  await button(page, LABELS.short).click();
  await button(page, 'Give it a new email').click();
  await at(page, 'payoff');
  check('changing the feedback changes the second email', (await page.getByTestId('draft-with').innerText()) !== mine);
  await page.goBack();
  await at(page, 'feedback');
  await button(page, LABELS.status).click();
  await page.goForward();
  await page.waitForTimeout(300);
  check('Forward with no feedback left stays on the question', await title(page, TITLES.feedback).isVisible());
  await page.evaluate(() => window.scrollTo(0, 300));
  await button(page, 'Start over').click();
  await at(page, 'meet');
  await page.waitForTimeout(400);
  const top = await page.evaluate(() => [scrollY, document.activeElement?.hasAttribute('data-screen-heading')]);
  check('Start over returns to the top, with focus on the heading', top[0] === 0 && top[1], String(top));
  await page.goBack();
  check('after Start over, one Back press leaves the page', page.url().endsWith('/survey'), page.url());
  await context.close();
});

section('instant Back', async () => {
  const { context, page } = await open();
  // Back at the very moment the new step appears, before the browser has even painted it.
  await page.goto(`${BASE}/reply-test`);
  await button(page, 'Give your intern feedback').click();
  await button(page, LABELS.plain).click();
  await page.evaluate(() => {
    const watcher = new MutationObserver(() => {
      if (!document.querySelector('[data-testid="draft-with"]')) return;
      watcher.disconnect();
      window.pressedBack = true;
      history.back();
    });
    watcher.observe(document.body, { childList: true, subtree: true });
  });
  await button(page, 'Give it a new email').click();
  await page.waitForFunction(() => window.pressedBack);
  await page.waitForTimeout(500);
  check('Back at the instant a step appears still moves one step', await title(page, TITLES.feedback).isVisible());
  // Then as fast as a thumb can go, in both directions.
  for (let i = 0; i < 4; i++) {
    await button(page, 'Give it a new email').click();
    await page.goBack();
  }
  check('rapid Next and Back never lose the place', (await at(page, 'feedback')) && (await button(page, LABELS.plain).getAttribute('aria-pressed')) === 'true');
  await context.close();
});

section('double tap', async () => {
  // Two taps in the same spot must never choose or skip something on the next screen.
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
    await at(page, 'meet');
    const seen = [];
    await twice(button(page, 'Give your intern feedback'));
    seen.push((await title(page, TITLES.feedback).isVisible()) && (await page.locator('[aria-pressed=true]').count()) === 0);
    await button(page, LABELS.plain).click();
    await twice(button(page, 'Give it a new email'));
    seen.push((await title(page, TITLES.payoff).isVisible()) && (await page.getByText('Which would you send?').isVisible()));
    await twice(button(page, 'Without it'));
    seen.push((await title(page, TITLES.payoff).isVisible()) && (await button(page, 'Without it').getAttribute('aria-pressed')) === 'true' && (await button(page, 'Get my instructions').isVisible()));
    await twice(button(page, 'Get my instructions'));
    seen.push((await title(page, TITLES.card).isVisible()) && (await button(page, 'Copy my instructions').isVisible()));
    check(`${width}x${height}: a double tap never chooses or skips anything`, seen.every(Boolean), seen.join(' '));
    await context.close();
  }
});

section('enlarged text and high contrast', async () => {
  for (const width of [320, 390]) {
    const { context, page } = await open({ width, height: 844 });
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '32px'; }));
    await page.goto(`${BASE}/reply-test`);
    let fine = true;
    await finish(page, { look: async (name) => { fine = (await layout(page, `200% ${name} ${width}`)) && fine; await shot(page, `200-${width}-${name}`); } });
    check(`text at 200% fits a ${width}px phone`, fine);
    await context.close();
  }
  const { context, page } = await open({ forcedColors: 'active' });
  await page.goto(`${BASE}/reply-test`);
  await button(page, 'Give your intern feedback').click();
  await button(page, LABELS.short).click();
  const fill = (name) => button(page, name).locator('span').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  check('high contrast mode shows which choice is on', (await fill(LABELS.short)) !== (await fill(LABELS.plain)));
  await context.close();
});

section('motion', async () => {
  for (const reducedMotion of ['reduce', 'no-preference']) {
    const { context, page } = await open({ reducedMotion });
    await page.goto(`${BASE}/reply-test`);
    const still = [];
    let animations = 0;
    const look = async () => {
      still.push(/still/.test(await page.locator('picture img').evaluate((el) => el.currentSrc)));
      animations += await page.evaluate(() => document.getAnimations().filter((a) => /^(intern|draft)-/.test(a.animationName ?? '')).length);
    };
    await finish(page, { look });
    if (reducedMotion === 'reduce') check('reduced motion: every robot is a still picture and nothing moves', still.every(Boolean) && animations === 0, `${still} ${animations}`);
    else check('otherwise the robot moves', !still.some(Boolean) && animations > 0, `${still} ${animations}`);
    check(`${reducedMotion}: no video, sound or player`, (await page.locator('video, audio').count()) === 0);
    await context.close();
  }
  // Pictures that never arrive must not hold anything up.
  const { context, page } = await open();
  await page.route(/\.webp$/, () => undefined);
  await page.goto(`${BASE}/reply-test`, { waitUntil: 'domcontentloaded' });
  const started = Date.now();
  const { card } = await finish(page);
  check('the exercise works at full speed while the robot pictures are still loading', /RULES/.test(card) && Date.now() - started < 6_000, `${Date.now() - started} ms`);
  await context.close();
});

section('keyboard', async () => {
  // Keyboard only: Tab to controls, Space or Enter to press them.
  const { context, page } = await open({ width: 320, height: 568, reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
  await page.goto(`${BASE}/reply-test`);
  await at(page, 'meet');
  const hidden = [];
  const tabTo = async (match) => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      const { found, issue } = await page.evaluate((m) => {
        const el = document.activeElement;
        const bar = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).position === 'sticky');
        const behind = el !== document.body && bar && !bar.contains(el) && el.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 1;
        return { found: (el.textContent ?? '').trim().includes(m) && el.matches('button, a, summary'), issue: behind ? (el.textContent ?? '').trim().slice(0, 30) : '' };
      }, match);
      if (issue) hidden.push(issue);
      if (found) return true;
    }
    return false;
  };
  const onHeading = () => page.evaluate(() => document.activeElement?.hasAttribute('data-screen-heading'));
  const steps = [];
  steps.push(await tabTo('Give your intern feedback'));
  await page.keyboard.press('Enter');
  steps.push((await at(page, 'feedback')) && (await onHeading()) && (await tabTo(LABELS.short)));
  await page.keyboard.press('Space');
  steps.push((await button(page, LABELS.short).getAttribute('aria-pressed')) === 'true' && (await tabTo(PREFER_FIRST)) && (await tabTo('Give it a new email')));
  await page.keyboard.press('Enter');
  steps.push((await at(page, 'payoff')) && (await onHeading()) && (await tabTo('With feedback')));
  await page.keyboard.press('Enter');
  steps.push((await button(page, 'With feedback').getAttribute('aria-pressed')) === 'true' && (await tabTo('Get my instructions')));
  await page.keyboard.press('Enter');
  steps.push((await at(page, 'card')) && (await onHeading()) && (await tabTo('Save it in Claude')) && (await tabTo('Copy my instructions')));
  await page.keyboard.press('Enter');
  steps.push(await button(page, 'Copied').waitFor().then(() => true, () => false));
  check('keyboard only, at 320 px: start to copied card, with focus on each new heading', steps.every(Boolean), steps.join(' '));
  check('keyboard focus is never behind the action bar', hidden.length === 0, hidden.join(' | '));
  await context.close();
});

section('copying', async () => {
  const { context, page } = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
  await page.goto(`${BASE}/reply-test`);
  await finish(page, { picks: ['plain', 'formal'] });
  await button(page, 'Copy my instructions').click();
  await button(page, 'Copied').waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  check('copies the whole card with one tap', copied.startsWith('When I ask you to write or edit a work email') && copied.endsWith('I decide what gets sent.') && /plain, everyday words/.test(copied) && /professional tone/.test(copied) && copied.length <= 1500, copied);
  await context.close();
  for (const [name, legacy] of [['older copy command', true], ['nothing', false]]) {
    const blocked = await open();
    await blocked.page.addInitScript((works) => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
      if (!works) document.execCommand = () => false;
    }, legacy);
    await blocked.page.goto(`${BASE}/reply-test`);
    await finish(blocked.page, { picks: ['plain', 'formal'] });
    await button(blocked.page, 'Copy my instructions').click();
    if (legacy) {
      check(`clipboard blocked, ${name} works: still copies`, await button(blocked.page, 'Copied').waitFor().then(() => true, () => false));
    } else {
      await blocked.page.getByText('Your browser blocked copying').waitFor();
      const selected = await blocked.page.evaluate(() => String(getSelection()).replace(/\n+/g, '\n').trim());
      check('clipboard blocked entirely: selects the whole card, line by line, and says so', selected === copied.replace(/\n+/g, '\n').trim(), selected);
    }
    await blocked.context.close();
  }
});

section('scrolling on other pages', async () => {
  const { context, page } = await open();
  const y = () => page.evaluate(() => Math.round(scrollY));
  const launch = 'Join my 90-day AI challenge';
  await page.goto(BASE);
  if (!(await page.getByRole('heading', { name: launch }).count())) { await context.close(); return; }
  const start = page.getByRole('link', { name: 'Or try Challenge #1 without joining' });
  await page.evaluate(() => window.scrollTo(0, 300));
  const scrolled = await y();
  await start.evaluate((el) => el.click());
  await at(page, 'meet');
  await page.goBack();
  await page.getByRole('heading', { name: launch }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 300));
  await start.evaluate((el) => el.click());
  await at(page, 'meet');
  const again = await y();
  await page.reload();
  await at(page, 'meet');
  await page.goBack();
  await page.getByRole('heading', { name: launch }).waitFor();
  const setting = await page.evaluate(() => history.scrollRestoration);
  check('the exercise opens at its top from a scrolled page, and leaves other pages their scrolling', scrolled > 100 && again === 0 && setting === 'auto', `${scrolled} ${again} ${setting}`);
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

section('page metadata', async () => {
  const { context, page, problems } = await open();
  await page.goto(`${BASE}/reply-test`);
  await page.waitForFunction(() => document.title.startsWith('Train your AI intern'));
  const noindex = await page.locator('meta[name="robots"]').getAttribute('content');
  await page.getByRole('link', { name: 'Untutorial home' }).click();
  await page.waitForFunction(() => !document.title.startsWith('Train'));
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
