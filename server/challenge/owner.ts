import { timingSafeEqual } from 'node:crypto';
import { GOAL } from '../../src/features/challenge/contract.js';
import { unsubscribeUrl } from './email.js';
import type { Env, Rpc } from './env.js';
import { sha256 } from './env.js';
import { allowed, cookie, escapeHtml, htmlPage, log, readCookie, sameOrigin } from './http.js';

const SESSION_COOKIE = 'untutorial_owner';
const PATH = '/api/owner';
const HOURS = 12;
const LOGINS_PER_HOUR = 10;
const ROWS = 500;

type Ready = Env & { rpc: Rpc; ownerPassword: string };
const isReady = (env: Env): env is Ready => Boolean(env.rpc && env.ownerPassword);
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

// The session is its expiry time and a signature over it. Changing the password or the database key ends every session.
const seal = (env: Ready, expires: string) => env.sign(`owner\n${sha256(env.ownerPassword)}`, expires);
function signedIn(env: Ready, request: Request, now: number): boolean {
  const [expires, signature = ''] = (readCookie(request, SESSION_COOKIE) ?? '').split('.');
  return /^\d{13}$/.test(expires) && Number(expires) > now && same(signature, seal(env, expires));
}

const notSetUp = (env: Env) => {
  const name = !env.rpc ? 'CHALLENGE_SUPABASE_URL or CHALLENGE_SUPABASE_SECRET_KEY' : 'CHALLENGE_OWNER_PASSWORD';
  const problem = env.rpc && env.ownerPasswordTooShort ? 'is shorter than 16 characters' : 'is missing';
  return htmlPage('Not set up', `<h1>This page isn’t set up yet</h1><p>This is a <strong>${env.environment}</strong> deployment, and its <strong>${name}</strong> ${problem}.</p><p>In Vercel’s Environment Variables, fix the one ticked for ${env.environment} and save it. Then redeploy: settings reach only new deployments.</p>`, { status: 503 });
};
const unavailable = () => htmlPage('Unavailable', '<h1>The database isn’t answering</h1><p>Nothing is lost. Try again in a minute. If it keeps happening, check that the Supabase project isn’t paused.</p>', { status: 503 });
const login = (message = '', status = 401) => htmlPage('Owner sign-in', `<h1>Owner sign-in</h1>${message && `<p role="alert">${message}</p>`}<form method="post" action="${PATH}"><input type="hidden" name="action" value="login"><label for="p">Password</label><input id="p" name="password" type="password" autocomplete="current-password" required autofocus><p><button>Sign in</button></p></form>`, { status });

export async function getOwner(request: Request, env: Env, now = Date.now()): Promise<Response> {
  if (!isReady(env)) return notSetUp(env);
  if (!signedIn(env, request, now)) return login();
  try {
    return new URL(request.url).searchParams.get('export') === 'emails' ? await exportEmails(env, request, now) : dashboard(await env.rpc<Report>('challenge_owner_report', { p_rows: ROWS }));
  } catch {
    log('owner', 'error');
    return unavailable();
  }
}

export async function postOwner(request: Request, env: Env, now = Date.now()): Promise<Response> {
  if (!isReady(env)) return notSetUp(env);
  if (!sameOrigin(request)) return login('That request didn’t come from this page. Please try again.', 403);
  const form = new URLSearchParams((await request.text()).slice(0, 2_000));
  const go = (value: string, days: number) => new Response(null, { status: 303, headers: { Location: PATH, 'Cache-Control': 'no-store', 'Set-Cookie': cookie(request, SESSION_COOKIE, value, { path: PATH, days, strict: true }) } });
  if (form.get('action') === 'logout') return go('', 0);
  try {
    if (!(await allowed(env, request, 'owner', LOGINS_PER_HOUR))) {
      log('owner_login', 'rate_limited');
      return login('Too many tries. Wait an hour, then try again.', 429);
    }
  } catch {
    return unavailable();
  }
  const right = same(form.get('password')?.trim() ?? '', env.ownerPassword);
  log('owner_login', right ? 'ok' : 'wrong');
  if (!right) return login('That password isn’t right.');
  const expires = String(now + HOURS * 3_600_000);
  return go(`${expires}.${seal(env, expires)}`, HOURS / 24);
}

const IST = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const when = (value: string) => IST.format(new Date(value));

interface Report {
  joined: number; challenges: number; helped: number; opted_in: number;
  by_challenge: Record<'title' | 'completed' | `${'joined' | 'anonymous'}_${'yes' | 'somewhat' | 'no'}` | 'not_yet' | 'did_not_help' | 'helped' | 'uncounted_real_work', string | number>[];
  enrolments: { email: string; created_at: string; join_source: string; updates_consent: boolean; unsubscribed_at: string | null }[];
  comments: { updated_at: string; title: string; useful: string | null; comment: string; joined: boolean }[];
}

function dashboard(r: Report): Response {
  const cell = (value: unknown, css = '') => `<td class="${css}">${escapeHtml(value)}</td>`;
  const table = (heads: string[], rows: string[], empty: string) => rows.length
    ? `<div class="scroll"><table><thead><tr>${heads.map((h) => `<th class="${h.startsWith('#') ? 'n' : ''}">${h.replace('#', '')}</th>`).join('')}</tr></thead><tbody>${rows.map((c) => `<tr>${c}</tr>`).join('')}</tbody></table></div>`
    : `<p class="dim">${empty}</p>`;
  const numbers = (c: Report['by_challenge'][number], ...keys: (keyof typeof c)[]) => cell(c.title) + keys.map((k) => cell(c[k], 'n')).join('');
  const each = (...keys: (keyof Report['by_challenge'][number])[]) => r.by_challenge.map((c) => numbers(c, ...keys));
  const capped = (shown: number, total: number) => (total > shown ? `<p class="dim">Showing the newest ${shown} of ${total}.</p>` : '');

  return htmlPage('90-day challenge', `
<div class="row"><h1 style="margin-right:auto">90-day challenge</h1><form method="post" action="${PATH}"><button class="plain" name="action" value="logout">Sign out</button></form></div>
${table(['', '#'], [
    ['People joined', r.joined], ['Agreed to emails', r.opted_in], [`People who say a challenge helped with real work (goal: ${GOAL})`, r.helped], ['Challenges released', r.challenges],
  ].map(([k, v]) => cell(k) + cell(v, 'n')), '')}
<p><a class="button" href="${PATH}?export=emails">Download emails (CSV)</a></p>
<p class="dim">Only people who agreed to emails and haven’t unsubscribed. Download it again before each send, and put each person’s unsubscribe link in their email.</p>
<h2>Finished</h2>${table(['Challenge', '#People who joined'], each('completed'), 'No challenges yet.')}
<p class="dim">People who haven’t joined aren’t counted here. Vercel Analytics counts everyone’s steps without identifying them.</p>
<h2>Was this challenge useful?</h2>
<h3>People who joined</h3>${table(['Challenge', '#Yes', '#Somewhat', '#No'], each('joined_yes', 'joined_somewhat', 'joined_no'), '')}
<h3>Anonymous</h3>${table(['Challenge', '#Yes', '#Somewhat', '#No'], each('anonymous_yes', 'anonymous_somewhat', 'anonymous_no'), '')}
<h2>Tried on a real work email?</h2>${table(['Challenge', '#Not yet', '#Tried, didn’t help', '#Tried, helped', '#Not counted'], each('not_yet', 'did_not_help', 'helped', 'uncounted_real_work'), '')}
<p class="dim">What people told us, not something we checked. “Not counted” answers came from a browser we can’t match to a signup, for example someone who joined again on a second device.</p>
<h2>Comments</h2>${table(['When (IST)', 'Challenge', 'Useful?', 'From', 'Comment'], r.comments.map((c) => cell(when(c.updated_at), 'date') + cell(c.title) + cell(c.useful) + cell(c.joined ? 'Joined' : 'Anonymous') + cell(c.comment, 'wrap')), 'No comments yet.')}
<h2>Signups</h2>${capped(r.enrolments.length, r.joined)}${table(['Email', 'Joined (IST)', 'From', 'Emails'], r.enrolments.map((e) => cell(e.email, 'wrap') + cell(when(e.created_at), 'date') + cell(e.join_source) + cell(e.updates_consent ? 'Yes' : e.unsubscribed_at ? 'Unsubscribed' : 'No')), 'Nobody has joined yet.')}
<p class="dim">Emails aren’t verified, so some may be mistyped.</p>`);
}

async function exportEmails(env: Ready, request: Request, now: number): Promise<Response> {
  const people = await env.rpc<{ email: string; created_at: string; updates_consent_at: string; updates_consent_source: string; unsubscribe_token: string }[]>('challenge_owner_emails');
  const line = (cells: string[]) => cells.map((c) => `"${c.replace(/"/g, '""')}"`).join(',');
  const csv = [
    line(['email', 'joined_at', 'agreed_to_emails_at', 'agreed_from', 'unsubscribe_link']),
    ...people.map((p) => line([p.email, p.created_at, p.updates_consent_at, p.updates_consent_source, unsubscribeUrl(new URL(request.url).origin, p.unsubscribe_token)])),
  ].join('\r\n');
  log('owner_export', 'ok');
  return new Response(`\uFEFF${csv}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `attachment; filename="challenge-emails-${new Date(now).toISOString().slice(0, 10)}.csv"`,
    },
  });
}
