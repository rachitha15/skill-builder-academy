// Browser acceptance run for /briefing-test. Needs a running site:
//   npm run build && npx vite preview --port 4173
//   BASE_URL=http://localhost:4173 node scripts/briefing-test-e2e.mjs
// Playwright is not a project dependency: use a global install, or `npx playwright install chromium`.
// SHOT_DIR saves screenshots. ONLY="keyboard" runs the sections whose names contain that text.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const URL_ = `${BASE}/briefing-test`;
const SHOTS = process.env.SHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const TITLES = {
  setup: 'Your meeting starts in 60 seconds', ask: 'What should I do with these?', briefing: 'Your briefing', message: 'Wait, you missed a message',
  updated: 'Your briefing, updated', elsewhere: 'Your turn to brief Pip', workflow: 'Now use it on your own work',
};
const FULL = /^Tell me what changed, whether we are ready/;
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
const press = (page, name) => button(page, name).click();
const title = (page, name) => page.getByRole('heading', { level: 1, name: TITLES[name], exact: true });
const at = (page, name) => title(page, name).waitFor().then(() => true, () => false);
const shot = async (page, name) => {
  if (!SHOTS) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
};
async function layoutIssue(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth) return `horizontal overflow ${doc.scrollWidth} > ${doc.clientWidth}`;
    const small = [...document.querySelectorAll('button, summary, a, textarea')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5);
    });
    return small.length ? `small target: ${small[0].textContent}` : '';
  });
}

const steps = {
  async toAsk(page) { await at(page, 'setup'); await press(page, 'Get Pip working'); await at(page, 'ask'); },
  async give(page) { await press(page, 'Last week’s review'); await press(page, 'RSVP tracker'); },
  async toBriefing(page) { await steps.toAsk(page); await steps.give(page); await press(page, FULL); await press(page, 'Ask Pip'); await at(page, 'briefing'); },
  async toMessage(page) { await steps.toBriefing(page); await press(page, 'Head to the meeting'); await at(page, 'message'); },
  async toUpdated(page) { await steps.toMessage(page); await press(page, 'Add the new message'); await press(page, 'Run it again'); await at(page, 'updated'); },
  async toElsewhere(page) { await steps.toUpdated(page); await press(page, 'The 8 people on hold have confirmed'); await press(page, 'Try a different job'); await at(page, 'elsewhere'); },
  async solve(page) {
    for (const s of ['Cover rules', 'Weekend rota', 'Message from Asha']) await press(page, s);
    await press(page, 'Is Saturday covered? Tell me why, and what to check.');
    await press(page, 'Ask Pip');
    await page.getByTestId('other-feedback').waitFor();
  },
  async toWorkflow(page) {
    await steps.toElsewhere(page); await steps.solve(page);
    await page.getByRole('group', { name: 'Before you tell the team' }).getByRole('button', { name: 'Message from Asha' }).click();
    await press(page, 'Use it on my own work'); await at(page, 'workflow');
  },
};

const sections = [];
const section = (name, run) => sections.push({ name, run });

for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932], [1280, 800]]) section(`width ${width}`, async () => {
  const { context, page, problems, requests } = await open({ width, height, scale: SHOTS ? 2 : 1, reducedMotion: 'reduce' });
  const issues = [];
  const look = async (name) => {
    const issue = await layoutIssue(page);
    if (issue) issues.push(`${name}: ${issue}`);
    await shot(page, `w${width}-${name}`);
  };
  await page.goto(URL_);
  await at(page, 'setup');
  await look('1-setup');
  await press(page, 'Get Pip working');
  await at(page, 'ask');
  await steps.give(page);
  await press(page, 'Summarise these for me.');
  await press(page, 'Ask Pip');
  await page.getByTestId('thin-answer').waitFor();
  await look('2-thin');
  await press(page, 'Ask for a full briefing');
  await at(page, 'briefing');
  await look('3-briefing');
  for (const ref of await page.getByRole('button', { name: /Show the source/ }).all()) await ref.click();
  await look('3-briefing-sources');
  await press(page, 'Head to the meeting');
  await at(page, 'message');
  await look('4-message');
  await press(page, 'Add the new message');
  await press(page, 'Run it again');
  await at(page, 'updated');
  await look('5-updated');
  await press(page, '8 new people signed up');
  await look('5-updated-wrong');
  await press(page, 'The 8 people on hold have confirmed');
  await look('5-updated-right');
  await press(page, 'Try a different job');
  await at(page, 'elsewhere');
  while (await page.getByRole('button', { name: /^Look inside/ }).count()) await page.getByRole('button', { name: /^Look inside/ }).first().click();
  await look('6-elsewhere');
  await steps.solve(page);
  await page.getByRole('group', { name: 'Before you tell the team' }).getByRole('button', { name: 'Message from Asha' }).click();
  await look('6-solved');
  await press(page, 'Use it on my own work');
  await at(page, 'workflow');
  await look('7-choose');
  await press(page, 'Report review');
  for (const summary of await page.locator('summary').all()) await summary.click();
  await page.getByLabel(/What would you actually use/).fill('Checking monthly reports');
  await look('7-workflow');
  check(`w${width}: every screen fits, with targets of 44 px or more`, !issues.length, issues.join(' | '));
  check(`w${width}: no console errors`, problems.length === 0, problems.join(' | '));
  const origin = new URL(BASE).origin;
  const outside = requests.filter((r) => new URL(r).origin !== origin && !/^(data|blob):|fonts\.(googleapis|gstatic)\.com/.test(r));
  check(`w${width}: no request to a model, a backend or anyone else`, !outside.length && !requests.some((r) => /functions\/v1|\/api\//.test(r)), outside.join(' | '));
  check(`w${width}: no cookies, and nothing in localStorage`, !(await context.cookies()).length && (await page.evaluate(() => localStorage.length)) === 0);
  await context.close();
});

section('the whole run, with motion', async () => {
  const { context, page, problems } = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
  await page.goto(URL_);
  await steps.toBriefing(page);
  const seats = (kind) => page.locator(`[data-seat=${kind}]`).count();
  check('first briefing: 38 confirmed, 8 held, 4 empty', (await seats('confirmed')) === 38 && (await seats('held')) === 8 && (await seats('empty')) === 4);
  const first = await page.locator('main').innerText();
  check('first briefing: says wait, and what to check', /38 people have confirmed, up 4/.test(first) && /short of the 45/.test(first) && /Has Group C confirmed since/.test(first) && /we wrote Pip’s answers in advance/.test(first));
  await press(page, 'Head to the meeting');
  await press(page, 'Add the new message');
  await press(page, 'Run it again');
  await at(page, 'updated');
  const early = await page.getByTestId('count').innerText();
  const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.animationName === 'seat-moved').length);
  await page.waitForFunction(() => document.querySelector('[data-testid=count]').textContent === '46');
  check('update: the count climbs from 38 to 46 and exactly 8 seats change', early === '38' && moving === 8, `${early} ${moving}`);
  check('update: 46 confirmed, none held, 4 left', (await seats('confirmed')) === 46 && (await seats('held')) === 0 && (await seats('empty')) === 4 && /4 places remain/.test(await page.locator('main').innerText()));
  await press(page, 'The 8 people on hold have confirmed');
  check('update: explains that nobody was counted twice, then what to check', /weren’t counted twice/.test(await page.locator('main').innerText()) && (await page.getByTestId('check-first').isVisible()));
  await press(page, 'Try a different job');
  await steps.solve(page);
  await page.waitForTimeout(700);
  const box = await page.getByTestId('other-answer').boundingBox();
  check('second job: Pip’s answer is brought into view', box.y >= 0 && box.y < 500, String(box.y));
  await page.getByRole('group', { name: 'Before you tell the team' }).getByRole('button', { name: 'Message from Asha' }).click();
  await press(page, 'Use it on my own work');
  await press(page, 'Planning');
  await page.getByLabel('What I need to decide').fill('Can we open the new office in May?');
  await press(page, 'Copy my workflow');
  await button(page, 'Copied').waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  check('copies the edited workflow', /Can we open the new office in May\?/.test(copied) && /MY RULE\nIt’s realistic only if/.test(copied) && /Evidence beside each important claim/.test(copied) && !/\[/.test(copied), copied);
  check('the whole run has no page errors', !problems.length, problems.join(' | '));
  await context.close();
});

section('evidence', async () => {
  const { context, page } = await open({ reducedMotion: 'reduce', width: 375, height: 667 });
  const openRefs = async () => {
    const seen = {};
    for (const b of await page.getByRole('button', { name: /^Show the source/ }).all()) {
      const name = (await b.innerText()).replace(/Show the source:\s*/, '').trim();
      await b.click();
      const panel = page.locator(`[id="${await b.getAttribute('aria-controls')}"]`);
      (seen[name] ??= []).push(...(await panel.locator('[data-marked]').allInnerTexts()).map((t) => t.replace(/This is the line:\s*/, '').replace(/^\d\n/, '').replace(/\s+/g, ' ').trim()));
      const fits = await panel.evaluate((el) => { const r = el.getBoundingClientRect(); return r.height > 0; });
      if (!fits) seen[name].push('hidden');
      await b.click();
    }
    return seen;
  };
  await page.goto(URL_);
  await steps.toBriefing(page);
  const first = await openRefs();
  check('first briefing: each reference marks its exact lines and rows', JSON.stringify(first['RSVP tracker: Group A, Group B']) === '["Group A 22 0","Group B 16 0"]' && /Last week: 34 confirmed/.test(first['Last week’s review: line 4']?.[0]) && /at least 45/.test(first['Last week’s review: line 2']?.[0]) && first['RSVP tracker: Group C']?.every((l) => l === 'Group C 0 8'), JSON.stringify(first));
  await press(page, 'Head to the meeting');
  await press(page, 'Add the new message');
  await press(page, 'Run it again');
  await at(page, 'updated');
  const second = await openRefs();
  check('updated briefing: points to the new message and the capacity', /All 8 people in Group C/.test(second['New message: line 1, line 3']?.[0]) && /Move them to confirmed/.test(second['New message: line 1, line 3']?.[1]) && /capacity: 50/.test(second['Last week’s review: line 1']?.[0]), JSON.stringify(second));
  await press(page, '8 new people signed up');
  const evidence = await page.getByTestId('evidence').filter({ visible: true }).locator('[data-marked]').allInnerTexts();
  check('a mistaken reason opens the line that corrects it', evidence.length === 2 && /same people already recorded as held/.test(evidence[0]), evidence.join(' | '));
  await context.close();
});

section('refresh and history', async () => {
  const { context, page } = await open({ reducedMotion: 'reduce' });
  await page.goto(`${BASE}/survey`);
  await page.goto(URL_);
  await steps.toWorkflow(page);
  await press(page, 'Weekly update');
  await page.getByLabel('My rule for deciding').fill('Only blockers');
  await page.reload();
  check('refresh keeps the card and what was typed', (await at(page, 'workflow')) && (await page.getByLabel('My rule for deciding').inputValue()) === 'Only blockers');
  const order = ['elsewhere', 'updated', 'message', 'briefing', 'ask', 'setup'];
  const seen = [];
  for (const name of order) {
    await page.goBack();
    seen.push(await at(page, name));
    if (name === 'updated') { await page.reload(); seen.push(await at(page, name)); }
  }
  check('Back goes one screen at a time, even after a refresh', seen.every(Boolean), seen.join(' '));
  for (const name of [...order].reverse().slice(1)) { await page.goForward(); seen.push(await at(page, name)); }
  check('Forward retraces every screen, with nothing to redo', seen.every(Boolean), seen.join(' '));
  for (let i = 0; i < 4; i++) await page.goBack();
  await at(page, 'ask');
  await press(page, 'Summarise these for me.');
  await page.goForward();
  await page.waitForTimeout(300);
  check('a different request means the old briefing is gone', await title(page, 'ask').isVisible());
  await press(page, FULL);
  await press(page, 'Ask Pip');
  await at(page, 'briefing');
  await press(page, 'Start over');
  await at(page, 'setup');
  await page.waitForTimeout(400);
  const top = await page.evaluate(() => [scrollY, document.activeElement?.hasAttribute('data-screen-heading')]);
  check('Start over returns to the top, with focus on the heading', top[0] === 0 && top[1], String(top));
  await press(page, 'Get Pip working');
  check('Start over clears every choice', (await page.locator('[aria-pressed=true]').count()) === 0);
  await page.goBack();
  await page.goBack();
  check('after Start over, Back leaves the page', page.url().endsWith('/survey'), page.url());
  await context.close();
});

section('leaving while Pip works', async () => {
  const { context, page, problems } = await open();
  await page.goto(URL_);
  await steps.toAsk(page);
  await steps.give(page);
  await press(page, FULL);
  await press(page, 'Ask Pip');
  await button(page, 'Pip is working…').waitFor();
  await page.goBack();
  const back = await at(page, 'setup');
  await page.waitForTimeout(3_200);
  const stayed = await title(page, 'setup').isVisible();
  await press(page, 'Get Pip working');
  check('Back while Pip is working stops it, and keeps the choices', back && stayed && (await button(page, 'Ask Pip').isEnabled()));
  await press(page, 'Ask Pip');
  await page.reload();
  check('refresh while Pip is working returns to the question', (await at(page, 'ask')) && (await button(page, 'Ask Pip').isEnabled()) && !problems.length, problems.join());
  await context.close();
});

section('small phones', async () => {
  // Nothing may depend on finding something off screen.
  for (const [width, height] of [[320, 568], [375, 667], [390, 664]]) {
    const { context, page } = await open({ width, height, hasTouch: true, isMobile: true });
    const visible = (locator) => locator.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const bar = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).position === 'sticky');
      return r.top >= 0 && r.bottom <= (bar ? bar.getBoundingClientRect().top : innerHeight) + 1;
    });
    await page.goto(URL_);
    await steps.toMessage(page);
    await press(page, 'Add the message');
    await page.waitForTimeout(500);
    await press(page, 'Run it again');
    await at(page, 'updated');
    await page.waitForTimeout(150);
    const numbers = (await visible(page.getByTestId('count'))) && (await visible(page.locator('.seat-moved').last()));
    await press(page, 'Answer your manager');
    await page.waitForTimeout(700);
    const question = await visible(page.getByRole('button', { name: '8 new people signed up' }));
    await page.getByRole('button', { name: '8 new people signed up' }).click();
    await page.waitForTimeout(700);
    const reply = await visible(page.getByTestId('reply'));
    check(`${width}x${height}: the seats that change, the question and the reply are each on screen when they matter`, numbers && question && reply, `${numbers} ${question} ${reply}`);
    await context.close();
  }
});

section('double tap', async () => {
  const { context, page } = await open({ width: 375, height: 667, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const twice = async (name) => {
    const box = await button(page, name).boundingBox();
    for (let i = 0; i < 2; i++) { await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(150); }
    await page.waitForTimeout(500);
  };
  await page.goto(URL_);
  const seen = [];
  await at(page, 'setup');
  await twice('Get Pip working');
  seen.push(await title(page, 'ask').isVisible());
  await steps.give(page);
  await press(page, FULL);
  await twice('Ask Pip');
  seen.push(await title(page, 'briefing').isVisible());
  await twice('Head to the meeting');
  seen.push(await title(page, 'message').isVisible());
  await twice('Add the message');
  seen.push(await title(page, 'message').isVisible());
  await twice('Run it again');
  seen.push(await title(page, 'updated').isVisible());
  await press(page, 'The 8 people on hold have confirmed');
  await twice('Try a different job');
  seen.push((await title(page, 'elsewhere').isVisible()) && (await page.locator('[aria-pressed=true]').count()) === 0);
  check('a double tap never skips a screen', seen.every(Boolean), seen.join(' '));
  await context.close();
});

section('keyboard', async () => {
  const { context, page } = await open({ width: 320, height: 568, reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
  await page.goto(URL_);
  await at(page, 'setup');
  const hidden = [];
  const missing = [];
  const go = async (match, key = 'Enter') => {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const { found, behind } = await page.evaluate((m) => {
        const el = document.activeElement;
        const bar = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).position === 'sticky');
        const name = (el.textContent ?? '').trim();
        return { found: name.startsWith(m) && el.matches('button, a, summary'), behind: el !== document.body && bar && !bar.contains(el) && el.getBoundingClientRect().height < 300 && el.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 1 ? name.slice(0, 30) : '' };
      }, match);
      if (behind) hidden.push(behind);
      if (found) return page.keyboard.press(key);
    }
    missing.push(match);
  };
  const headings = [];
  const on = async (name) => headings.push((await at(page, name)) && (await page.evaluate(() => document.activeElement?.hasAttribute('data-screen-heading'))));
  await go('Look inside: Last week');
  await go('Get Pip working');
  await on('ask');
  await go('Last week’s review', 'Space');
  await go('RSVP tracker', 'Space');
  await go('Tell me what changed', 'Space');
  await go('Ask Pip');
  await on('briefing');
  await go('Show the source: RSVP tracker: Group A');
  const shown = await page.getByTestId('evidence').filter({ visible: true }).count();
  await go('Head to the meeting');
  await on('message');
  await go('Add the new message');
  await go('Run it again');
  await on('updated');
  await go('The 8 people on hold', 'Space');
  await go('Try a different job');
  await on('elsewhere');
  for (const s of ['Cover rules', 'Weekend rota', 'Message from Asha']) await go(s, 'Space');
  await go('Is Saturday covered', 'Space');
  await go('Ask Pip');
  await page.getByTestId('other-feedback').waitFor();
  await page.waitForFunction(() => document.activeElement?.textContent === 'Pip’s answer').catch(() => headings.push(false));
  await go('Message from Asha', 'Space');
  await go('Use it on my own work');
  await on('workflow');
  await go('Meeting prep', 'Space');
  await go('Copy my workflow');
  const copied = await button(page, 'Copied').waitFor().then(() => true, () => false);
  check('keyboard only, at 320 px: start to copied workflow', !missing.length && copied && shown === 1, `${missing} ${copied} ${shown}`);
  check('focus moves to each new heading', headings.length === 6 && headings.every(Boolean), headings.join(' '));
  check('keyboard focus is never behind the action bar', !hidden.length, hidden.join(' | '));
  await context.close();
});

section('enlarged text, high contrast and reduced motion', async () => {
  for (const width of [320, 390]) {
    const { context, page } = await open({ width, height: 844, reducedMotion: 'reduce' });
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '32px'; }));
    await page.goto(URL_);
    const issues = [];
    const look = async (name) => { const issue = await layoutIssue(page); if (issue) issues.push(`${name}: ${issue}`); await shot(page, `200-${width}-${name}`); };
    await at(page, 'setup'); await look('setup');
    await steps.toBriefing(page); await look('briefing');
    await press(page, 'Head to the meeting'); await look('message');
    await press(page, 'Add the new message'); await press(page, 'Run it again'); await at(page, 'updated'); await look('updated');
    await press(page, 'The 8 people on hold have confirmed'); await press(page, 'Try a different job'); await steps.solve(page); await look('elsewhere');
    await page.getByRole('group', { name: 'Before you tell the team' }).getByRole('button', { name: 'Cover rules' }).click();
    await press(page, 'Use it on my own work'); await press(page, 'Meeting prep'); await look('workflow');
    check(`text at 200% fits a ${width}px phone`, !issues.length, issues.join(' | '));
    await context.close();
  }
  const { context, page } = await open({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.goto(URL_);
  await steps.toBriefing(page);
  const fill = (kind) => page.locator(`[data-seat=${kind}]`).first().evaluate((el) => getComputedStyle(el).backgroundColor + getComputedStyle(el).borderStyle);
  check('high contrast mode tells confirmed, held and empty apart', new Set([await fill('confirmed'), await fill('held'), await fill('empty')]).size === 3);
  await shot(page, 'contrast-briefing');
  await press(page, 'Head to the meeting');
  await press(page, 'Add the new message');
  await press(page, 'Run it again');
  await at(page, 'updated');
  const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.animationName).length);
  check('reduced motion: nothing moves and the final numbers show at once', moving === 0 && (await page.getByTestId('count').innerText()) === '46' && /still/.test(await page.locator('picture img').evaluate((el) => el.currentSrc)), String(moving));
  await context.close();
});

section('files and copying', async () => {
  const { context, page } = await open({ reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  await page.goto(URL_);
  await steps.toWorkflow(page);
  await page.getByText('Practise first with Pip’s files').click();
  const files = {};
  for (const name of ['last-review.txt', 'rsvp-tracker.csv', 'late-update.txt']) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name }).click()]);
    files[download.suggestedFilename()] = readFileSync(await download.path(), 'utf8');
  }
  check('the three files download with the same figures', files['rsvp-tracker.csv'] === 'Group,Confirmed,Held\nGroup A,22,0\nGroup B,16,0\nGroup C,0,8\n' && /Room capacity: 50[^]*at least 45[^]*Last week: 34/.test(files['last-review.txt']) && /All 8 people in Group C/.test(files['late-update.txt']), JSON.stringify(files));
  await press(page, 'Copy the prompt');
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  await page.getByText('Can’t attach files?').click();
  await press(page, 'Copy it all as text');
  const pasted = await page.evaluate(() => navigator.clipboard.readText());
  check('the prompt copies, with a version that has both files as text', /at least 45/.test(prompt) && !/Group A,22,0/.test(prompt) && pasted.startsWith(prompt) && /Group A,22,0/.test(pasted) && !/All 8 people/.test(pasted));
  await context.close();
  // Some in-app browsers block copying altogether.
  const blocked = await open({ reducedMotion: 'reduce' });
  await blocked.page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); document.execCommand = () => false; });
  await blocked.page.goto(URL_);
  await steps.toWorkflow(blocked.page);
  await press(blocked.page, 'Report review');
  await press(blocked.page, 'Copy my workflow');
  await blocked.page.getByText('Your browser blocked copying').waitFor();
  const selected = await blocked.page.evaluate(() => String(getSelection()).trim());
  check('clipboard blocked: shows the text and selects all of it', /^Help me with this task/.test(selected) && /count anything twice\.$/.test(selected) && (await blocked.page.getByTestId('workflow').isVisible()), selected.slice(0, 80));
  await blocked.context.close();
});

section('weak connections and blocked storage', async () => {
  {
    const { context, page } = await open();
    await page.route(/BriefingTest-.*\.js/, (route) => route.abort());
    await page.goto(URL_);
    check('a failed download offers a reload, not a blank page', await button(page, 'Reload').waitFor().then(() => true, () => false));
    await context.close();
  }
  const { context, page, problems } = await open({ reducedMotion: 'reduce' });
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('blocked'); } }));
  await page.route(/\.webp$/, () => undefined);
  await page.goto(URL_, { waitUntil: 'domcontentloaded' });
  await steps.toWorkflow(page);
  check('works with storage blocked and Pip’s pictures still loading', !problems.length, problems.join(' | '));
  await context.close();
});

section('private preview', async () => {
  const { context, page } = await open();
  const html = await (await page.request.get(`${URL_}/index.html`)).text();
  check('the page’s own HTML says noindex', /<meta name="robots" content="noindex/.test(html) && /Briefing Test \(private preview\)/.test(html));
  await page.goto(URL_);
  await at(page, 'setup');
  check('noindex and the title hold while it’s open', (await page.locator('meta[name=robots]').first().getAttribute('content')).includes('noindex') && /Briefing Test/.test(await page.title()), await page.title());
  for (const url of ['/', '/reply-test', '/course/skills']) {
    await page.goto(BASE + url);
    await page.getByRole('heading', { level: 1 }).waitFor();
    if (await page.locator('a[href*="briefing"]').count()) check(`${url} doesn’t link to it`, false);
  }
  check('no page links to it', true);
  await context.close();
});

const only = process.env.ONLY;
const queue = sections.filter((s) => !only || s.name.includes(only));
await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 6) }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    await next.run().catch((error) => check(`${next.name}: ran to the end`, false, error.message.split('\n').slice(0, 4).join(' ')));
  }
}));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
