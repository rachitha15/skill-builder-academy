// Acceptance run for the 90-day challenge, against the real functions, the real migration and a
// throwaway database. Never touches a live project.
//   npm run build && node scripts/challenge-e2e.mjs      (DIST=folder, SHOT_DIR=/some/folder saves screenshots)
// Playwright and PGlite are not project dependencies: see README in docs/challenge.
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { startServer } from './challenge-server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = process.env.DIST ?? 'dist';
const SHOTS = process.env.SHOT_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const realLog = console.log;
const serverLog = [];
let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  ok ? passed++ : failed++;
  realLog(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === '' ? '' : `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
};
console.log = (line) => serverLog.push(String(line));

const server = await startServer({ dist: DIST });
const { base, db } = server;
const count = async (table, where = 'true') => Number((await db.sql(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`))[0].n);
const counts = async () => (await fetch(`${base}/api/challenge`)).json();

/** One browser, without the browser: keeps its cookies and its own network address. */
function person() {
  const jar = new Map();
  const ip = `t-${randomUUID()}`;
  const visit = randomUUID();
  const call = async (method, url, { body, headers = {}, keep = true } = {}) => {
    const response = await fetch(base + url, { method, redirect: 'manual', body, headers: { origin: base, 'x-test-ip': ip, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers } });
    if (keep) for (const c of response.headers.getSetCookie()) {
      const [pair, ...rest] = c.split('; ');
      const at = pair.indexOf('=');
      rest.includes('Max-Age=0') ? jar.delete(pair.slice(0, at)) : jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
    return response;
  };
  const act = (action, options = {}) => call('POST', '/api/challenge', { ...options, body: JSON.stringify({ visit, ...action }), headers: { 'content-type': 'application/json', ...options.headers } });
  return {
    jar, call, act,
    join: (email, more = {}, options) => act({ action: 'join', email, updates: false, source: 'homepage', completed: [], fax: '', ...more }, options),
    rate: (useful, comment) => act({ action: 'feedback', challenge: 'reply-test', useful, comment }),
    tried: (answer, challenge = 'reply-test') => act({ action: 'real-work', challenge, answer }),
    form: (fields) => call('POST', '/api/owner', { body: new URLSearchParams(fields).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } }),
  };
}

let browser;
async function open({ width = 390, height = 844, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: SHOTS ? 2 : 1, extraHTTPHeaders: { 'x-test-ip': `t-${randomUUID()}` }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const problems = [];
  const api = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => r.url().includes('/api/') && api.push(`${r.method()} ${r.postDataJSON()?.action ?? ''}`.trim()));
  await page.route(/fonts\.(googleapis|gstatic)\.com|_vercel/, (r) => r.abort());
  return { context, page, problems, api };
}
const button = (page, name) => page.getByRole('button', { name, exact: true });
const sees = (page, text) => page.getByText(text).first().waitFor().then(() => true, () => false);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }); };
async function toCard(page) {
  await button(page, 'Give your intern feedback').click();
  await button(page, 'Make it shorter').click();
  await button(page, 'Give it a new email').click();
  await button(page, 'Get my instructions').click();
  await page.getByRole('heading', { level: 1, name: 'Take your intern with you' }).waitFor();
  return page.getByTestId('card').innerText();
}
const focused = (page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
const layout = (page) => page.evaluate(() => {
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth) return `overflow ${doc.scrollWidth} > ${doc.clientWidth}`;
  const small = [...document.querySelectorAll('button, a, summary, textarea, input:not([type=checkbox]):not([tabindex="-1"]), label:has(input[type=checkbox])')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5); });
  return small.length ? `small target: ${small[0].textContent || small[0].name}` : '';
});
const launch = /90 days\. 100 professionals/.test(readdirSync(path.join(DIST, 'assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(path.join(DIST, 'assets', f), 'utf8')).join());

try {
  browser = await chromium.launch();

  // --- The database and the API. Counts are exact, so these run one after another.
  {
    check('counts start at zero, with one real challenge', JSON.stringify(await counts()) === '{"joined":0,"challenges":1,"helped":0}', await counts());

    const asha = person();
    await asha.join('Asha@Example.com ', { updates: true, completed: ['reply-test', 'made-up'] });
    const other = person();
    const [first, second] = [await other.join('ASHA@example.com', { updates: true }), await person().join('new.person@example.com')];
    check('joining twice with one email makes one signup, with the same answer as a new one', (await count('challenge_participants')) === 2 && first.status === second.status && (await first.text()) === (await second.text()) && first.headers.getSetCookie().length === second.headers.getSetCookie().length);
    const crowd = await Promise.all(Array.from({ length: 20 }, () => person().join('race@example.com')));
    check('20 signups at the same moment with one email make one', crowd.every((r) => r.status === 200) && (await count('challenge_participants', "email = 'race@example.com'")) === 1);
    await person().join('a.sha@example.com');
    await person().join('asha+ai@example.com');
    check('dots and +tags are different people', (await count('challenge_participants')) === 5);
    check('consent is stored with its time and source, and only when given', JSON.stringify(await db.sql("SELECT updates_consent AS c, updates_consent_at IS NOT NULL AS t, updates_consent_source AS s FROM challenge_participants WHERE email IN ('asha@example.com','race@example.com') ORDER BY email")) === '[{"c":true,"t":true,"s":"homepage"},{"c":false,"t":false,"s":null}]');

    await Promise.all([1, 2, 3].map(() => asha.act({ action: 'complete', challenge: 'reply-test' })));
    check('finishing again and again counts once', (await count('challenge_completions')) === 1);
    await other.act({ action: 'complete', challenge: 'reply-test' });
    check('knowing an email gives no access to that person', (await count('challenge_completions')) === 1);

    await asha.rate('yes');
    check('a good rating does not count as real-world help', (await counts()).helped === 0);
    await asha.tried('helped');
    await asha.tried('helped');
    check('"it helped" counts one person, once', (await counts()).helped === 1);
    await asha.tried('did_not_help');
    check('changing the answer takes it back', (await counts()).helped === 0);
    await db.sql("INSERT INTO challenge_catalogue (id, title, released_at) VALUES ('second', 'Second', now()), ('later', 'Later', now() + interval '9 days')");
    await asha.tried('helped');
    await asha.tried('helped', 'second');
    const now = await counts();
    check('helped by two challenges is still one person', now.helped === 1 && (await count('challenge_feedback', "real_work = 'helped'")) === 2, now);
    check('an unreleased challenge is not counted as released', now.challenges === 2, now);
    await asha.rate('somewhat', 'First thought');
    await asha.rate('no');
    check('feedback is updated in place, and keeps the comment', JSON.stringify(await db.sql("SELECT useful, comment, real_work FROM challenge_feedback WHERE participant_id IS NOT NULL AND challenge_id = 'reply-test'")) === '[{"useful":"no","comment":"First thought","real_work":"helped"}]');
    await other.tried('helped');
    await person().tried('helped');
    check('"it helped" from anyone who has not proved they joined does not count', (await counts()).helped === 1);

    const ravi = person();
    await ravi.rate('somewhat', 'Before joining');
    await ravi.join('ravi@example.com');
    await ravi.rate('yes');
    await ravi.tried('helped');
    check('a rating given before joining stays anonymous, and is still one rating', JSON.stringify(await db.sql("SELECT f.useful, f.comment, p.email FROM challenge_feedback f LEFT JOIN challenge_participants p ON p.id = f.participant_id WHERE f.comment = 'Before joining' OR p.email = 'ravi@example.com' ORDER BY f.created_at")) === '[{"useful":"yes","comment":"Before joining","email":null},{"useful":null,"comment":null,"email":"ravi@example.com"}]');
    check('that person now counts as helped', (await counts()).helped === 2);

    const lost = person();
    await lost.join('lost@example.com', {}, { keep: false });
    await lost.join('lost@example.com');
    await lost.act({ action: 'complete', challenge: 'reply-test' });
    check('a retry after a lost reply still belongs to its signup', (await count('challenge_completions c JOIN challenge_participants p ON p.id = c.participant_id', "p.email = 'lost@example.com'")) === 1);

    // What someone probing could compare: replies, and whether their cookie changes.
    const probe = async (email) => {
      const p = person();
      const seen = [];
      const look = async (r) => seen.push(r.status, await r.text(), r.headers.getSetCookie().map((c) => c.replace(/=[0-9a-f]{64}/, '=T')).join());
      await look(await p.join(email));
      const mine = p.jar.get('untutorial_member');
      for (const c of ['reply-test', 'nope']) await look(await p.act({ action: 'complete', challenge: c }));
      await look(await p.rate('yes'));
      await look(await p.tried('helped'));
      await look(await p.join(`${randomUUID()}@example.com`));
      seen.push(p.jar.get('untutorial_member') === mine);
      await look(await p.act({ action: 'leave' }));
      return JSON.stringify(seen);
    };
    const [taken, unused] = [await probe('race@example.com'), await probe('unused@example.com')];
    check('nothing a browser does afterwards shows whether an email had already joined', taken === unused, `${taken}\n${unused}`);

    const unsure = person();
    const consent = async () => (await db.sql("SELECT updates_consent AS c FROM challenge_participants WHERE email = 'unsure@example.com'"))[0].c;
    await unsure.join('unsure@example.com', { updates: true }, { keep: false });
    await unsure.join('unsure@example.com', { updates: false, completed: ['reply-test'] }, { keep: false });
    const off = await consent();
    await unsure.join('unsure@example.com', { updates: true });
    check('after a lost reply, the latest choice about emails wins, and a finished challenge is kept', off === false && (await consent()) === true && (await count('challenge_completions c JOIN challenge_participants p ON p.id = c.participant_id', "p.email = 'unsure@example.com'")) === 1);
    await db.sql("DELETE FROM challenge_participants WHERE email = 'unsure@example.com'");

    const dropped = person();
    await dropped.act({ action: 'feedback', challenge: 'reply-test', useful: 'no', comment: 'Lost reply' }, { keep: false });
    await dropped.join('dropped@example.com');
    await dropped.rate('yes');
    const once = await db.sql("SELECT f.useful FROM challenge_feedback f LEFT JOIN challenge_participants p ON p.id = f.participant_id WHERE f.comment = 'Lost reply' OR p.email = 'dropped@example.com'");
    await dropped.act({ action: 'leave' });
    check('a rating whose reply was lost is updated by the retry, and goes when they leave', JSON.stringify(once) === '[{"useful":"yes"}]' && (await count('challenge_feedback', "comment = 'Lost reply'")) === 0);

    const laptop = person();
    await laptop.rate('no', 'Private before');
    await laptop.join('race@example.com');
    await laptop.tried('not_yet');
    const secondBrowser = person();
    await secondBrowser.join('race@example.com');
    await secondBrowser.rate('no', 'Private after');
    const kept = await count('challenge_feedback', "comment LIKE 'Private%'");
    for (const p of [laptop, secondBrowser]) await p.act({ action: 'leave' });
    check('leaving deletes everything that browser sent, even if its email was taken, and nobody else\'s signup', kept === 2 && (await count('challenge_feedback', "comment LIKE 'Private%'")) === 0 && (await count('challenge_participants', "email = 'race@example.com'")) === 1 && laptop.jar.size === 1);

    await db.sql("INSERT INTO challenge_rate_limits SELECT 'old:' || n, 1, now() - interval '1 minute' FROM generate_series(1, 50) n");
    const together = await Promise.all(Array.from({ length: 30 }, () => person().act({ action: 'complete', challenge: 'reply-test' })));
    check('30 visitors at once are all served, and old limits are tidied away', together.every((r) => r.status === 200) && (await count('challenge_rate_limits', "bucket LIKE 'old:%'")) === 0);
    const v6 = [];
    for (let i = 1; i <= 41; i++) v6.push((await person().join(`v6-${i}@example.com`, { fax: 'x' }, { headers: { 'x-test-ip': `2600:3c00::${i.toString(16)}:1:1:1` } })).status);
    check('one IPv6 connection is limited as one, however its address is written', v6[39] === 200 && v6[40] === 429, v6.join());
    check('an email with an apostrophe can join', (await person().join('Siobhan.O’Brien@example.com')).status === 200 && (await count('challenge_participants', "email = 'siobhan.o''brien@example.com'")) === 1);

    const before = await count('challenge_participants');
    check('an unknown challenge is refused', (await asha.rate.call(null, 'yes')).status === 200 && (await asha.tried('helped', 'nope')).status === 400);
    check('bad emails, other sites and bots save nothing', (await person().join('nope')).status === 400 && (await person().join('x@example.com', {}, { headers: { origin: 'https://evil.example' } })).status === 403 && (await person().join('bot@example.com', { fax: '555' })).status === 200 && (await count('challenge_participants')) === before);
    const busy = person();
    const statuses = [];
    for (let i = 0; i < 42; i++) statuses.push((await busy.join(`busy${i}@example.com`, { fax: 'x' })).status);
    check('one address can send 40 signups an hour, then must wait', statuses.filter((s) => s === 200).length === 40 && statuses.at(-1) === 429, statuses.join());
    check('no address is stored', (await db.sql("SELECT bucket FROM challenge_rate_limits")).every((r) => /^[a-z]+:[0-9a-f]{64}$/.test(r.bucket)));

    check('public numbers hold three counts and no one\'s details', Object.keys(await counts()).join() === 'joined,challenges,helped');
    const refused = await Promise.all(['challenge_public_counts', 'challenge_owner_report', 'challenge_owner_emails'].map((f) => fetch(`${db.url}/rest/v1/rpc/${f}`, { method: 'POST', body: f.endsWith('report') ? '{"p_rows":5}' : '{}', headers: { apikey: 'public-browser-key', 'content-type': 'application/json' } }).then((r) => r.status)));
    check('the public browser key can run none of it', refused.every((s) => s === 401 || s === 403), refused.join());

    // --- Owner
    const stranger = person();
    const shut = [await stranger.call('GET', '/api/owner'), await stranger.call('GET', '/api/owner?export=emails'), await asha.call('GET', '/api/owner?export=emails'), await stranger.form({ action: 'login', password: 'guess' })];
    check('dashboard and export are closed to strangers and participants', shut.every((r) => r.status === 401) && !(await Promise.all(shut.map((r) => r.text()))).join().includes('@example.com'));
    const owner = person();
    await owner.form({ action: 'login', password: server.password });
    const page = await (await owner.call('GET', '/api/owner')).text();
    check('dashboard shows signups, comments and the export', ['asha@example.com', 'Before joining', '?export=emails', 'Somewhat', 'Tried, helped'].every((t) => page.includes(t)));
    const csv = async () => (await (await owner.call('GET', '/api/owner?export=emails')).text()).trim().split('\r\n').slice(1);
    const rows = await csv();
    check('export holds only people who agreed to emails', rows.length === 1 && rows[0].startsWith('"asha@example.com"'), rows);
    const link = new URL(rows[0].match(/"([^"]+unsubscribe[^"]+)"/)[1]);
    await fetch(link);
    const untouched = (await csv()).length === 1;
    await fetch(link, { method: 'POST', body: 'List-Unsubscribe=One-Click' });
    check('opening an unsubscribe link changes nothing; pressing the button does', untouched && (await csv()).length === 0);
    const guesser = person();
    const tries = [];
    for (let i = 0; i < 11; i++) tries.push((await guesser.form({ action: 'login', password: `guess-${i}` })).status);
    check('password guesses are limited', tries.at(-1) === 429 && tries.at(-2) === 401);
    await owner.form({ action: 'logout' });
    check('signing out works', (await owner.call('GET', '/api/owner')).status === 401);

    await asha.act({ action: 'leave' });
    check('leaving deletes the person and lowers the counts', (await count('challenge_participants', "email = 'asha@example.com'")) === 0 && (await count('challenge_feedback', "comment = 'First thought'")) === 0 && (await counts()).helped === 1);

    db.control.down = true;
    const down = [await fetch(`${base}/api/challenge`), await person().join('down@example.com')];
    check('with the database down, numbers are "unavailable", not zero', down.every((r) => r.status === 503) && !/\d/.test(await down[0].text()));
    db.control.down = false;
    check('no email or comment reaches the server log', serverLog.length > 50 && !/@|example|thought/.test(serverLog.join()), serverLog.find((l) => /@|example|thought/.test(l)));
  }

  // --- In a browser. Each has its own visitor, so they can run together.
  const sections = {
    'anonymous visitor': async () => {
      const { context, page, problems, api } = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
      await page.goto(launch ? base : `${base}/reply-test`);
      if (launch) await page.getByRole('link', { name: 'Or try Challenge #1 without joining' }).click();
      const card = await toCard(page);
      await button(page, 'Copy my instructions').click();
      await button(page, 'Copied').waitFor();
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      check('anonymous visitor finishes and copies the card without joining', copied.replace(/\s/g, '') === card.replace(/\s/g, ''));
      check('the exercise itself sends nothing to the API', api.every((c) => c === 'GET') && api.length <= 1, api.join());
      check('and sets no cookie', (await context.cookies()).length === 0);
      await button(page, 'Somewhat').click();
      const saved = await sees(page, 'Saved. Thank you.');
      await page.getByRole('textbox', { name: /Anything to add/ }).fill('Short and clear');
      await button(page, 'Send comment').click();
      const commented = (await sees(page, 'Sent. Thank you.')) && (await count('challenge_feedback', "comment = 'Short and clear' AND participant_id IS NULL AND useful = 'somewhat'")) === 1;
      await page.getByRole('textbox', { name: /Anything to add/ }).fill('');
      await button(page, 'Remove comment').click();
      check('a comment can be taken back', (await sees(page, 'Removed.')) && (await count('challenge_feedback', "comment = 'Short and clear'")) === 0);
      check('anonymous feedback and comment are saved, apart from signups', saved && commented && !problems.length, problems.join());
      await context.close();
    },
    'invited inside the exercise': async () => {
      const { context, page, problems } = await open();
      await page.addInitScript(() => {
        window.steps = [];
        let hook;
        window.va = (kind, value) => { if (kind === 'beforeSend') hook = value; else if (hook) window.steps.push(new URL(hook({ url: location.href }).url).pathname); };
      });
      await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }); });
      await page.goto(`${base}${launch ? '/' : '/reply-test'}?source=linkedin`);
      if (launch) await page.getByRole('link', { name: 'Or try Challenge #1 without joining' }).click();
      const inside = page.url().endsWith('/reply-test?source=linkedin');
      await toCard(page);
      await page.waitForTimeout(500); // Taps are ignored just after a change, and Playwright scrolls about while it waits.
      await button(page, 'Copy my instructions').click();
      await page.waitForTimeout(500);
      await button(page, 'Join challenge').click();
      await page.waitForTimeout(150);
      const ready = (await page.evaluate(() => document.activeElement?.getAttribute('name'))) === 'email' && (await button(page, 'Join challenge').count()) === 0 && (await page.getByLabel('Your email').evaluate((el) => { const r = el.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight - 70; }));
      await page.keyboard.type('invited@example.com');
      await page.keyboard.press('Enter');
      await sees(page, 'You’re in. Thank you!');
      const steps = await page.evaluate(() => window.steps);
      check('after copying, the main button leads to joining', ready && (await count('challenge_participants', "email = 'invited@example.com'")) === 1 && !problems.length, problems.join());
      check('visits and joins are counted by where people came from, with nothing personal', inside && steps.filter((s) => s.startsWith('/challenge/')).join() === `${launch ? '/challenge/visit/linkedin,' : ''}/challenge/joined/linkedin` && steps.includes('/reply-test/start/linkedin') && !steps.join().includes('invited'), steps.join());
      await context.close();

      // The invitation: not under a double tap, gone while the form is in view, back when it isn't, never after leaving.
      const invite = await open({ hasTouch: true });
      await invite.page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }); });
      await invite.page.goto(`${base}/reply-test`);
      await toCard(invite.page);
      await invite.page.waitForTimeout(500);
      const box = await button(invite.page, 'Copy my instructions').boundingBox();
      for (let i = 0; i < 2; i++) { await invite.page.touchscreen.tap(box.x + box.width / 2, box.y + 20); await invite.page.waitForTimeout(150); }
      const still = (await invite.page.evaluate(() => scrollY)) === 0;
      const offered = [];
      const offer = async () => { await invite.page.waitForTimeout(200); offered.push(await button(invite.page, 'Join challenge').count()); };
      await offer();
      await invite.page.waitForTimeout(350);
      await button(invite.page, 'Join challenge').click();
      await offer();
      await invite.page.evaluate(() => scrollTo(0, 0));
      await offer();
      await button(invite.page, 'Join challenge').click();
      await invite.page.keyboard.type('brief@example.com');
      await invite.page.keyboard.press('Enter');
      await sees(invite.page, 'You’re in. Thank you!');
      await invite.page.reload();
      await invite.page.waitForTimeout(500);
      await button(invite.page, 'Copy my instructions').click();
      await button(invite.page, 'Leave').click();
      await button(invite.page, 'Leave and delete').click();
      await sees(invite.page, /Everything sent from this browser is deleted/);
      await invite.page.evaluate(() => scrollTo(0, 0));
      await offer();
      check('the invitation to join appears only when it helps', still && offered.join() === '1,0,1,0', `${still} ${offered}`);
      await invite.context.close();

      if (launch) {
        const back = await open();
        await back.page.goto(`${base}/?source=instagram`);
        await back.page.getByRole('link', { name: 'Or try Challenge #1 without joining' }).click();
        await back.page.getByRole('link', { name: 'Untutorial home' }).click();
        await back.page.getByRole('heading', { level: 1, name: 'Join my 90-day AI challenge' }).waitFor();
        check('where someone came from survives the logo link', back.page.url() === `${base}/?source=instagram`, back.page.url());
        await back.context.close();
      }

      const moved = await open();
      await moved.page.route('**/api/challenge', async (r) => { await new Promise((k) => setTimeout(k, 500)); await r.fulfill({ status: 500, json: {} }); });
      await moved.page.goto(`${base}/reply-test`);
      await moved.page.getByText('Join first').click();
      await moved.page.getByLabel('Your email').fill('moved@example.com');
      await button(moved.page, 'Join the challenge').click();
      await toCard(moved.page);
      check('a signup that fails after moving on is mentioned at the end', await sees(moved.page, /couldn’t confirm that you’ve joined/));
      await moved.context.close();

      const early = await open();
      await early.page.goto(`${base}/reply-test`);
      await early.page.getByText('Join first').click();
      await early.page.getByLabel('Your email').fill('early@example.com');
      await button(early.page, 'Join the challenge').click();
      const welcomed = await sees(early.page, 'You’re in. Thank you!');
      const stale = await early.page.getByText(/Join first|at the end/).count();
      await toCard(early.page);
      await early.page.waitForTimeout(300);
      check('joining on the first screen works, and the finish is credited', welcomed && !stale && (await early.page.getByLabel('Your email').count()) === 0 && (await count('challenge_completions c JOIN challenge_participants p ON p.id = c.participant_id', "p.email = 'early@example.com'")) === 1);
      await early.context.close();
    },
    'joining at the end': async () => {
      const { context, page, problems, api } = await open();
      await page.goto(`${base}/reply-test`);
      const card = await toCard(page);
      await shot(page, 'end-form');
      await page.getByLabel('Your email').fill('not an email');
      await button(page, 'Join the challenge').click();
      check('end screen: a wrong email is caught before sending', (await sees(page, /doesn’t look right/)) && api.length === 0);
      await shot(page, 'end-invalid');
      await page.getByLabel('Your email').fill('end@example.com');
      await page.getByLabel('Your email').press('Enter');
      const welcomed = await sees(page, 'You’re in. Thank you!');
      await shot(page, 'end-joined');
      check('end screen: joining keeps the visitor on their card', welcomed && page.url() === `${base}/reply-test` && (await page.getByTestId('card').innerText()) === card);
      check('end screen: the finished challenge is credited', (await count('challenge_completions c JOIN challenge_participants p ON p.id = c.participant_id', "p.email = 'end@example.com'")) === 1);
      await button(page, 'Back to my instructions').click();
      check('end screen: "Back to my instructions" returns to the card', (await page.evaluate(() => scrollY)) === 0 && (await page.getByTestId('card').isVisible()));
      await button(page, 'Back').click();
      await page.getByRole('heading', { level: 1, name: 'Your intern remembered' }).waitFor();
      await page.goForward();
      check('Back and Forward still work, and it does not ask again', (await sees(page, 'You’ve joined the challenge.')) && (await page.getByLabel('Your email').count()) === 0);
      const readable = await page.evaluate(() => document.cookie);
      check('pages cannot read the signup cookie, and nothing readable holds the email', !/member|example/.test(readable + JSON.stringify(await page.evaluate(() => ({ ...localStorage, ...sessionStorage })))), readable);

      // Coming back later: a new tab in the same browser.
      const later = await context.newPage();
      await later.goto(`${base}/reply-test`);
      await toCard(later);
      const asked = await sees(later, 'Have you tried this on a real work email?');
      await button(later, 'Tried it; it helped').click();
      check('on a later visit, one tap records real-world help', asked && (await sees(later, /I’m glad it helped/)) && (await count('challenge_feedback f JOIN challenge_participants p ON p.id = f.participant_id', "p.email = 'end@example.com' AND f.real_work = 'helped'")) === 1);
      await shot(later, 'end-returning');
      if (launch) {
        await later.goto(base);
        const kept = await button(later, 'Tried it; it helped').getAttribute('aria-pressed');
        await shot(later, 'home-returning');
        await button(later, 'Not yet').click();
        await sees(later, /Come back and tell me/);
        check('homepage shows that answer and lets it change', kept === 'true' && (await count('challenge_feedback f JOIN challenge_participants p ON p.id = f.participant_id', "p.email = 'end@example.com' AND f.real_work = 'not_yet'")) === 1);
        await button(later, 'Leave').click();
        await button(later, 'Leave and delete').click();
        check('leaving from the page deletes the signup', (await sees(later, /Everything sent from this browser is deleted/)) && (await count('challenge_participants', "email = 'end@example.com'")) === 0);
      }
      check('end screen: no page errors', !problems.length, problems.join());
      await context.close();
    },
    'everything fails': async () => {
      const { context, page, problems } = await open();
      await page.route('**/api/challenge', (r) => r.abort());
      if (launch) {
        await page.goto(base);
        check('homepage says the numbers are unavailable, and shows no zeros', (await sees(page, /aren’t available right now/)) && (await page.getByRole('progressbar').count()) === 0);
        await shot(page, 'home-unavailable');
      }
      await page.goto(`${base}/reply-test`);
      const card = await toCard(page);
      await button(page, 'Yes').click();
      const feedback = await sees(page, /That didn’t save\. It’s fine to skip this/);
      await page.getByLabel('Your email').fill('fail@example.com');
      await button(page, 'Join the challenge').click();
      const joining = await sees(page, /couldn’t confirm that you’ve joined/);
      await shot(page, 'end-failed');
      check('with the backend gone, the card stays and each failure says so', feedback && joining && (await page.getByTestId('card').innerText()) === card && (await page.getByLabel('Your email').inputValue()) === 'fail@example.com');
      await page.unroute('**/api/challenge');
      await button(page, 'Join the challenge').click();
      const recovered = await sees(page, 'You’re in. Thank you!');
      await page.getByRole('button', { name: 'Try again' }).click();
      check('and both work on a second try', recovered && (await sees(page, 'Saved. Thank you.')) && (await count('challenge_participants', "email = 'fail@example.com'")) === 1 && !problems.length, problems.join());
      await context.close();
    },
    'slow and limited': async () => {
      const { context, page } = await open();
      await page.goto(`${base}/reply-test`);
      await toCard(page);
      let sent = 0;
      await page.route('**/api/challenge', async (r) => { sent++; await new Promise((k) => setTimeout(k, 500)); await r.fulfill({ status: 429, json: { ok: false } }); });
      await page.getByLabel('Your email').fill('slow@example.com');
      await button(page, 'Join the challenge').dblclick();
      const waiting = await button(page, 'Joining…').isVisible();
      check('a double tap sends once, shows progress, and a limit is explained', waiting && (await sees(page, /Try again in an hour/)) && sent === 1, `${waiting} ${sent}`);
      await context.close();
    },
    'lost reply, then a reload': async () => {
      const { context, page } = await open();
      await page.goto(`${base}/reply-test`);
      await toCard(page);
      let lose = true;
      await page.route('**/api/challenge', async (r) => { if (!lose) return r.continue(); await r.fetch(); await context.clearCookies(); await r.abort(); }); // fetch() keeps the reply's cookies, a lost reply wouldn't.
      const enter = async () => { await page.getByLabel('Your email').fill('lostreply@example.com'); await button(page, 'Join the challenge').click(); };
      await enter();
      const told = await sees(page, /couldn’t confirm that you’ve joined/);
      lose = false;
      await page.reload();
      await enter();
      await sees(page, 'You’re in. Thank you!');
      const clean = await page.evaluate(() => localStorage.getItem('untutorial-joining') === null);
      await page.reload();
      await button(page, 'Leave').click();
      await button(page, 'Leave and delete').click();
      await sees(page, /Everything sent from this browser is deleted/);
      check('a lost reply and a reload still leave the person in control of their signup', told && clean && (await count('challenge_participants', "email = 'lostreply@example.com'")) === 0);
      await context.close();
    },
    'slow reply while reading or typing': async () => {
      const run = async (email, meanwhile) => {
        const { context, page } = await open();
        await page.goto(`${base}/reply-test`);
        await toCard(page);
        await button(page, 'Yes').click();
        await sees(page, 'Saved. Thank you.');
        await page.route('**/api/challenge', async (r) => { await new Promise((k) => setTimeout(k, 900)); await r.continue(); });
        await page.getByLabel('Your email').fill(email);
        await button(page, 'Join the challenge').click();
        const result = await meanwhile(page);
        await context.close();
        return result;
      };
      const typing = await run('typing@example.com', async (page) => {
        const box = page.getByRole('textbox', { name: /Anything to add/ });
        await box.focus();
        await page.keyboard.type('a comment typed while waiting for the reply to come', { delay: 35 });
        await page.getByRole('heading', { name: 'You’re in. Thank you!' }).waitFor();
        await page.keyboard.type(' back');
        return (await box.inputValue()) === 'a comment typed while waiting for the reply to come back' && (await page.getByRole('region', { name: '90-day challenge' }).getByRole('status').innerText()) === 'You’re in. Thank you!';
      });
      const reading = await run('reading@example.com', async (page) => {
        await page.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
        await page.getByRole('heading', { name: 'You’re in. Thank you!' }).waitFor({ state: 'attached' });
        await page.waitForTimeout(150);
        return page.evaluate(() => scrollY === 0);
      });
      check('a slow reply never takes the cursor or moves the page', typing && reading, `${typing} ${reading}`);
    },
    'keyboard': async () => {
      const { context, page } = await open();
      await page.goto(`${base}/reply-test`);
      await toCard(page);
      await page.getByLabel('Your email').focus();
      await page.keyboard.type('keys@example.com');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Space');
      const ticked = await page.getByRole('checkbox').isChecked();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      const heading = await page.waitForFunction(() => document.activeElement?.textContent === 'You’re in. Thank you!').then(() => true, () => false);
      check('works by keyboard: the hidden field is skipped, and focus lands on the thank-you', ticked && heading && (await count('challenge_participants', "email = 'keys@example.com' AND updates_consent")) === 1);
      // Leaving and "Try again" also keep the keyboard somewhere sensible.
      await page.reload();
      await button(page, 'Yes').click();
      const at = [];
      const press = async (name) => { await button(page, name).focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(250); at.push(await focused(page)); };
      await press('Leave');
      await press('Stay');
      await press('Leave');
      await press('Leave and delete');
      check('leaving keeps keyboard focus at each step, and clears the answers above it', /^Leave, and delete/.test(at[0]) && at[1] === 'Leave' && /^Leave, and/.test(at[2]) && /^Done\. Everything/.test(at[3]) && (await page.locator('[aria-pressed=true]').count()) === 0, at);
      await page.route('**/api/challenge', (r) => r.abort());
      await button(page, 'No').click();
      await button(page, 'Try again').waitFor();
      await page.unroute('**/api/challenge');
      await press('Try again');
      const rating = at.at(-1);
      if (launch) {
        await page.route('**/api/challenge', (r) => r.abort());
        await page.goto(base);
        await button(page, 'Try again').waitFor();
        await press('Try again');
        const stayed = at.at(-1) === 'Try again';
        await page.unroute('**/api/challenge');
        await press('Try again');
        check('retrying keeps keyboard focus', rating === 'No' && stayed && /people say a challenge helped/.test(at.at(-1)), at);
      } else check('retrying keeps keyboard focus', rating === 'No', at);
      await context.close();
    },
    'deleting from an email link': async () => {
      const { context, page } = await open();
      await page.goto(`${base}/reply-test`);
      await toCard(page);
      await page.getByLabel('Your email').fill('link@example.com');
      await button(page, 'Join the challenge').click();
      await sees(page, 'You’re in. Thank you!');
      const [{ t }] = await db.sql("SELECT unsubscribe_token AS t FROM challenge_participants WHERE email = 'link@example.com'");
      await page.goto(`${base}/api/unsubscribe?t=${t}`);
      await button(page, 'Delete my email and answers').click();
      await page.getByRole('heading', { name: 'Deleted' }).waitFor();
      await page.goto(`${base}/reply-test`);
      await toCard(page);
      await button(page, 'Leave').click();
      await button(page, 'Leave and delete').click();
      check('deleting from an email link works, and that browser can still clear itself', (await sees(page, /Everything sent from this browser is deleted/)) && (await count('challenge_participants', "email = 'link@example.com'")) === 0);
      await context.close();
    },
    'owner in a browser': async () => {
      const { context, page } = await open();
      await page.goto(`${base}/api/owner`);
      await shot(page, 'owner-login');
      await page.getByLabel('Password').fill(server.password);
      await button(page, 'Sign in').click();
      const inside = await page.getByRole('heading', { name: '90-day challenge' }).waitFor().then(() => true, () => false);
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download emails (CSV)' }).click()]);
      await shot(page, 'owner');
      const fits = await layout(page);
      await button(page, 'Sign out').click();
      check('owner signs in, downloads the CSV and signs out', inside && /^challenge-emails-.*\.csv$/.test(download.suggestedFilename()) && !fits && (await page.getByLabel('Password').waitFor().then(() => true, () => false)), fits);
      await context.close();
    },
  };
  if (launch) sections['joining on the homepage'] = async () => {
    const { context, page, problems } = await open();
    await page.goto(base);
    await button(page, 'Join the challenge').click();
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('name'));
    await page.getByLabel('Your email').fill('home@example.com');
    await button(page, 'Join the challenge').click();
    const welcomed = await sees(page, 'You’re in. Thank you!');
    await shot(page, 'home-joined');
    await page.getByRole('link', { name: 'Start Challenge #1' }).click();
    await page.getByRole('heading', { level: 1, name: 'Meet your AI intern' }).waitFor();
    await toCard(page);
    await page.waitForTimeout(300);
    check('homepage: join, then straight into Challenge #1, which is credited', focused === 'email' && welcomed && (await count('challenge_completions c JOIN challenge_participants p ON p.id = c.participant_id', "p.email = 'home@example.com'")) === 1 && !problems.length, problems.join());
    await page.goto(base);
    check('homepage: a joined browser is not asked again, after a reload too', (await sees(page, 'You’ve joined the challenge.')) && (await button(page, 'Join the challenge').count()) === 0);
    await context.close();
  };
  for (const [width, height, zoom] of [[320, 568], [390, 844], [768, 1024], [1280, 800], [320, 700, 2]]) sections[`layout ${width}${zoom ? ' large text' : ''}`] = async () => {
    const { context, page } = await open({ width, height });
    if (zoom) await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '32px'; }));
    const issues = [];
    const look = async (name) => { const issue = await layout(page); if (issue) issues.push(`${name}: ${issue}`); await shot(page, `w${width}${zoom ? '-large' : ''}-${name}`); };
    if (launch) {
      await page.goto(base);
      await page.getByRole('progressbar').waitFor();
      await look('home');
      await button(page, 'Join the challenge').click();
      await look('home-form');
    }
    await page.goto(`${base}/reply-test`);
    await toCard(page);
    await button(page, 'Yes').click();
    await sees(page, 'Saved. Thank you.');
    await look('end');
    await page.getByLabel('Your email').fill(`w${width}${zoom ?? ''}@example.com`);
    await button(page, 'Join the challenge').click();
    await sees(page, 'You’re in. Thank you!');
    await look('end-joined');
    if (launch) { await page.goto(base); await page.getByRole('progressbar').waitFor(); await look('home-joined'); }
    check(`fits at ${width}px${zoom ? ' with text at 200%' : ''}, with targets of 44 px or more`, !issues.length, issues.join(' | '));
    await context.close();
  };
  const queue = Object.entries(sections);
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let next; (next = queue.shift());) await next[1]().catch((e) => check(`${next[0]} finished`, false, e.message.slice(0, 500)));
  }));

  // --- What ships to the browser
  const code = readdirSync(path.join(DIST, 'assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(path.join(DIST, 'assets', f), 'utf8')).join('\n');
  check('no server setting or database function name is in the browser code', code.includes('/api/challenge') && !/CHALLENGE_SUPABASE|CHALLENGE_OWNER|CHALLENGE_EMAIL|service_role|sb_secret|challenge_(join|owner|answer|participants)/.test(code));
} catch (error) {
  check('run finished', false, error.stack);
} finally {
  await browser?.close();
  await server.stop();
}
realLog(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
