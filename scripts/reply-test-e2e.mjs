// Browser acceptance run for /reply-test in curated mode. Needs a running site:
//   npm run build && npx vite preview --port 4173
//   BASE_URL=http://localhost:4173 node scripts/reply-test-e2e.mjs
// Playwright is not a project dependency: use a global install, or `npx playwright install chromium`.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const SHOTS = process.env.SHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const WIDTHS = [[320, 568], [375, 667], [390, 844], [430, 932], [1280, 800]];
const ROLES = ['General office', 'Operations', 'Customer support', 'Marketing / sales', 'Finance', 'Engineering / IT', 'People / HR'];
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `: ${detail}`}`);
};

const browser = await chromium.launch();

async function open({ width = 390, height = 844, scale = 1, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, acceptDownloads: true, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  const problems = [];
  const requests = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource|_vercel|non-existent route: \/nope/.test(m.text()) && problems.push(m.text()));
  page.on('request', (r) => requests.push(`${r.method()} ${r.url()}`));
  return { context, page, problems, requests };
}
const button = (page, name) => page.getByRole('button', { name, exact: true });
const heading = (page) => page.locator('[data-screen-heading]').innerText();
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
};
async function layout(page, label) {
  const issue = await page.evaluate(() => {
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth) return `horizontal overflow ${doc.scrollWidth} > ${doc.clientWidth}`;
    const small = [...document.querySelectorAll('button, summary, a, label')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5);
    });
    return small.length ? `small target: ${small[0].textContent}` : '';
  });
  if (issue) check(`${label} layout`, false, issue);
  return !issue;
}
async function start(page, role) {
  await page.goto(`${BASE}/reply-test`);
  if (role) await page.getByRole('radio', { name: role }).check();
  await button(page, 'Try the Reply Test').click();
  await button(page, 'Make it better').waitFor();
}
async function round(page, { option = 0, label, shots = false }) {
  let fine = await layout(page, `${label} scenario`);
  if (shots) await shot(page, `${label}-2-scenario`);
  await page.getByRole('button', { name: /Reveal what’s off/ }).click();
  await page.getByText('All eight writing habits').click();
  fine = (await layout(page, `${label} audit`)) && fine;
  if (shots) await shot(page, `${label}-3-audit`);
  await button(page, 'Make it better').click();
  await page.locator('input[name="decision"]').nth(option).check();
  fine = (await layout(page, `${label} decision`)) && fine;
  if (shots) await shot(page, `${label}-4-decision`);
  await button(page, 'Show my improved reply').click();
  await page.getByTestId('improved-reply').waitFor();
  fine = (await layout(page, `${label} reveal`)) && fine;
  if (shots) await shot(page, `${label}-5-reveal`);
  return fine;
}

const sections = [];
const section = (name, run) => sections.push({ name, run });

for (const [width, height] of WIDTHS) section(`width ${width}`, async () => {
  const { context, page, problems, requests } = await open({ width, height, scale: SHOTS ? 2 : 1 });
  const label = `w${width}`;
  await page.goto(`${BASE}/reply-test`);
  await page.locator('[data-screen-heading]').waitFor();
  const cta = await button(page, 'Try the Reply Test').boundingBox();
  check(`${label}: first action is visible without scrolling`, !!cta && cta.y + cta.height <= height);
  let fine = await layout(page, `${label} landing`);
  await shot(page, `${label}-1-landing`);
  await start(page);
  fine = (await round(page, { label, shots: true })) && fine;
  await button(page, 'Get my writing playbook').click();
  await page.getByTestId('playbook').waitFor();
  fine = (await layout(page, `${label} playbook`)) && fine;
  await shot(page, `${label}-6-playbook`);
  await button(page, 'Try it on another situation').click();
  fine = (await round(page, { label: `${label}-transfer`, option: 1, shots: width === 390 })) && fine;
  await button(page, 'Get my writing playbook').click();
  await page.getByTestId('playbook').waitFor();
  check(`${label}: both rounds complete, no overflow or small targets`, fine);
  check(`${label}: no console errors`, problems.length === 0, problems.join(' | '));
  const outside = requests.filter((r) => /supabase|anthropic|openai/.test(r));
  check(`${label}: no model or backend request`, outside.length === 0, outside.join(' | '));
  await context.close();
});

section('every role and decision', async () => {
  const { context, page, problems } = await open();
  let fine = true;
  for (const role of ROLES) {
    await start(page, role);
    for (const option of [0, 1, 2]) {
      if (option > 0) {
        await button(page, 'Back').click();
      } else {
        await button(page, 'Make it better').click();
      }
      await page.locator('input[name="decision"]').nth(option).check();
      await button(page, 'Show my improved reply').click();
      await page.getByTestId('improved-reply').waitFor();
      fine = (await layout(page, `${role} option ${option}`)) && fine;
    }
    await button(page, 'Start over').click();
    fine = fine && (await heading(page)).startsWith('Can AI make you better');
  }
  check('every role completes with every decision, and Start over works', fine && !problems.length, problems.join(' | '));
  await context.close();
});

section('refresh and history', async () => {
  const { context, page } = await open();
  await start(page, 'Finance');
  const title = await heading(page);
  await round(page, { label: 'refresh' });
  const reply = await page.getByTestId('improved-reply').innerText();
  await page.reload();
  check('refresh keeps the reply on screen', (await page.getByTestId('improved-reply').innerText()) === reply);
  await page.goBack();
  const decided = await page.locator('input[name="decision"]').nth(0).isChecked();
  check('browser Back returns to the decision with the choice kept', decided);
  await page.goBack();
  await page.getByText('Step 1 of 4').waitFor();
  check('browser Back again returns to the scenario', (await heading(page)) === title);
  await page.goForward();
  await page.goForward();
  check('browser Forward returns to the reply', (await page.getByTestId('improved-reply').innerText()) === reply);
  await context.close();
});

section('double tap', async () => {
  // Two taps in the same spot must never skip a screen.
  const { context, page } = await open();
  const twice = async (name) => {
    const box = await button(page, name).boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.click(x, y);
    await page.waitForTimeout(150);
    await page.mouse.click(x, y);
    await page.waitForTimeout(500);
  };
  const step = () => page.getByText(/Step \d of 4/).innerText();
  await page.goto(`${BASE}/reply-test`);
  const seen = [];
  await twice('Try the Reply Test');
  seen.push(await step());
  await button(page, 'Make it better').click();
  await page.waitForTimeout(500);
  await page.locator('input[name="decision"]').first().check();
  await twice('Show my improved reply');
  seen.push(await step());
  await twice('Get my writing playbook');
  seen.push(await step());
  check('a double tap never skips a screen', ['Step 1', 'Step 3', 'Step 4'].every((s, i) => seen[i].startsWith(s)), seen.join(' | '));
  await context.close();

  // In landscape the button scrolls with the page, so new content lands under the finger.
  for (const [width, height] of [[667, 375], [844, 390]]) {
    const wide = await open({ width, height, hasTouch: true, isMobile: true });
    let downloads = 0;
    wide.page.on('download', () => downloads++);
    const tapTwice = async (name) => {
      await button(wide.page, name).scrollIntoViewIfNeeded();
      const box = await button(wide.page, name).boundingBox();
      for (let i = 0; i < 2; i++) {
        await wide.page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        await wide.page.waitForTimeout(150);
      }
      await wide.page.waitForTimeout(500);
    };
    await start(wide.page);
    await wide.page.waitForTimeout(500);
    await tapTwice('Make it better');
    const picked = await wide.page.locator('input[name="decision"]:checked').count();
    await wide.page.locator('input[name="decision"]').first().check();
    await button(wide.page, 'Show my improved reply').click();
    await wide.page.waitForTimeout(500);
    await tapTwice('Get my writing playbook');
    const arrived = /Step 4/.test(await wide.page.getByText(/Step \d of 4/).innerText());
    check(`landscape ${width}x${height}: a double tap picks and downloads nothing`, picked === 0 && downloads === 0 && arrived, `picked=${picked} downloads=${downloads}`);
    await wide.context.close();
  }
});

section('history after start over', async () => {
  const { context, page } = await open();
  await page.goto(`${BASE}/survey`);
  await start(page, 'Finance');
  await round(page, { label: 'restart' });
  await button(page, 'Get my writing playbook').click();
  await button(page, 'Start over').click();
  await page.waitForTimeout(300);
  const landed = (await heading(page)).startsWith('Can AI make you better');
  await page.goBack();
  check('after Start over, one Back press leaves the page', landed && page.url().endsWith('/survey'), page.url());

  // Changing the first decision after finishing both rounds.
  await start(page);
  await round(page, { label: 'both-1' });
  await button(page, 'Get my writing playbook').click();
  await button(page, 'Try it on another situation').click();
  await round(page, { label: 'both-2' });
  for (let i = 0; i < 5; i++) await button(page, 'Back').click();
  await page.locator('input[name="decision"]').nth(1).check();
  await page.goForward();
  await page.waitForTimeout(400);
  check('Forward stays put when the next step needs a new reply', /Step 2 of 4/.test(await page.getByText(/Step \d of 4/).innerText()) && !(await page.getByText('Second situation').count()));
  await button(page, 'Show my improved reply').click();
  await page.getByTestId('improved-reply').waitFor();
  let moved = true;
  for (const step of ['Step 2', 'Step 1']) {
    await page.goBack();
    moved = moved && (await page.getByText(`${step} of 4`).waitFor().then(() => true, () => false));
  }
  check('every Back press after that moves one step', moved);
  await context.close();
});

section('enlarged text, landscape and high contrast', async () => {
  for (const width of [320, 360, 390]) {
    const big = await open({ width, height: 844 });
    await big.page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '32px'; }));
    await big.page.goto(`${BASE}/reply-test`);
    let fine = await layout(big.page, `200% landing ${width}`);
    await start(big.page, 'Finance');
    fine = (await layout(big.page, `200% scenario ${width}`)) && fine;
    await button(big.page, 'Make it better').click();
    await big.page.locator('input[name="decision"]').first().check();
    fine = (await layout(big.page, `200% decision ${width}`)) && fine;
    await button(big.page, 'Show my improved reply').click();
    await big.page.getByTestId('improved-reply').waitFor();
    fine = (await layout(big.page, `200% reveal ${width}`)) && fine;
    const tab = await button(big.page, 'Improved reply').evaluate((el) => el.scrollWidth <= el.clientWidth);
    if (SHOTS) await shot(big.page, `big-${width}-reveal`);
    await button(big.page, 'Get my writing playbook').click();
    fine = (await layout(big.page, `200% playbook ${width}`)) && fine;
    check(`text at 200% fits a ${width}px phone`, fine && tab, `tab fits: ${tab}`);
    await big.context.close();
  }

  const wide = await open({ width: 667, height: 375 });
  await start(wide.page);
  await button(wide.page, 'Make it better').click();
  const option = await wide.page.locator('input[name="decision"]').first().boundingBox();
  check('landscape phone: the first option is on screen', option.y + 40 < 375, `y=${option.y}`);
  await wide.context.close();

  const contrast = await open({ forcedColors: 'active' });
  await contrast.page.goto(`${BASE}/reply-test`);
  const dot = contrast.page.locator('label:has(input:checked) span span').first();
  const [fill, back] = await dot.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(document.body).backgroundColor]);
  check('high contrast mode shows which option is selected', fill !== back && fill !== 'rgba(0, 0, 0, 0)', `${fill} on ${back}`);
  if (SHOTS) await shot(contrast.page, 'forced-colors');
  await contrast.context.close();
});

section('focus stays clear of the bar', async () => {
  const { context, page } = await open({ width: 320, height: 568 });
  await start(page);
  await round(page, { label: 'focus' });
  const hidden = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const issue = await page.evaluate(() => {
      const el = document.activeElement;
      const bar = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).position === 'sticky');
      if (!bar || bar.contains(el) || el === document.body) return '';
      return el.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 1 ? el.textContent.trim().slice(0, 30) : '';
    });
    if (issue) hidden.push(issue);
  }
  check('keyboard focus is never behind the action bar', hidden.length === 0, hidden.join(' | '));
  await context.close();
});

section('failed page download', async () => {
  const { context, page } = await open();
  await page.route(/ReplyTest-.*\.js/, (route) => route.abort());
  await page.goto(`${BASE}/reply-test`);
  check('a failed download offers a reload, not a blank page', await page.getByRole('button', { name: 'Reload' }).waitFor().then(() => true, () => false));
  await context.close();
});

section('export', async () => {
  const { context, page } = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
  await start(page);
  await round(page, { label: 'export' });
  await button(page, 'Get my writing playbook').click();
  await button(page, 'Copy to clipboard').click();
  await page.getByText('Copied to your clipboard.').first().waitFor({ state: 'attached' });
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Download .txt').click()]);
  const text = readFileSync(await download.path(), 'utf8');
  check('download is a .txt that matches the copied playbook', download.suggestedFilename() === 'My-AI-Writing-Playbook.txt' && text === copied && text.length > 1500);
  await context.close();
});

section('clipboard blocked', async () => {
  const { context, page } = await open();
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await start(page);
  await round(page, { label: 'blocked' });
  await button(page, 'Copy this reply').click();
  const selected = await page.evaluate(() => String(window.getSelection()));
  const reply = await page.getByTestId('improved-reply').innerText();
  check('blocked clipboard selects the text and says so', selected.trim() === reply.trim() && (await page.getByText('Your browser blocked copying').isVisible()));
  await context.close();
});

section('storage blocked', async () => {
  const { context, page, problems } = await open();
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('blocked'); } }));
  await start(page);
  await round(page, { label: 'no-storage' });
  check('works with session storage blocked', problems.length === 0, problems.join(' | '));
  await context.close();
});

section('keyboard', async () => {
  // Keyboard only: Tab to controls, arrows and Space on radios, Enter on buttons.
  const { context, page } = await open({ width: 1280, height: 800, reducedMotion: 'reduce' });
  await page.goto(`${BASE}/reply-test`);
  const tabTo = async (match) => {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate((m) => (document.activeElement?.getAttribute('name') === m) || document.activeElement?.textContent?.trim().startsWith(m), match)) return true;
    }
    return false;
  };
  let ok = await tabTo('role');
  await page.keyboard.press('ArrowRight');
  ok = (await tabTo('Try the Reply Test')) && ok;
  await page.keyboard.press('Enter');
  await button(page, 'Make it better').waitFor();
  ok = ok && (await page.evaluate(() => document.activeElement?.hasAttribute('data-screen-heading')));
  ok = (await tabTo('Make it better')) && ok;
  await page.keyboard.press('Enter');
  ok = (await tabTo('decision')) && ok;
  await page.keyboard.press('Space');
  ok = (await tabTo('Show my improved reply')) && ok;
  await page.keyboard.press('Enter');
  await page.getByTestId('improved-reply').waitFor();
  check('keyboard only: role to improved reply, focus lands on each heading', ok);
  await context.close();
});

section('instant Back', async () => {
  const { context, page } = await open();
  // Back at the very moment the new step appears, before the browser has even painted it.
  await start(page);
  await button(page, 'Make it better').click();
  await page.locator('input[name="decision"]').first().check();
  await page.evaluate(() => {
    const watcher = new MutationObserver(() => {
      if (!document.querySelector('[data-testid="improved-reply"]')) return;
      watcher.disconnect();
      window.pressedBack = true;
      history.back();
    });
    watcher.observe(document.body, { childList: true, subtree: true });
  });
  await button(page, 'Show my improved reply').click();
  await page.waitForFunction(() => window.pressedBack);
  await page.waitForTimeout(500);
  check('Back at the instant a step appears still moves one step', (await page.getByText(/Step \d of 4/).innerText()).startsWith('Step 2'));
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
