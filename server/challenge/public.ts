import type { BrowserState, ChallengeRequest, PublicCounts } from '../../src/features/challenge/contract.js';
import { COMMENT_MAX, REAL_WORK, SOURCES, STATE_COOKIE, USEFUL, emptyState, isChallengeId, isOneOf, readState, writeState } from '../../src/features/challenge/contract.js';
import { sendWelcome } from './email.js';
import type { Env, Rpc } from './env.js';
import { DbError, sha256 } from './env.js';
import { MAX_BODY, allowed, cookie, log, readCookie, sameOrigin } from './http.js';

/** Proves which signup this browser made. Pages can't read it. */
export const MEMBER_COOKIE = 'untutorial_member';
/** Lets someone who hasn't joined change their own answer. Never linked to a signup. */
const ANONYMOUS_COOKIE = 'untutorial_feedback';
export const PATH = '/api/challenge';
const YEAR = 365;
const JOINS_PER_HOUR = 40;
const ANSWERS_PER_HOUR = 90;

const json = (status: number, body: unknown, headers: [string, string][] = [['Cache-Control', 'no-store']]) =>
  new Response(JSON.stringify(body), { status, headers: [['Content-Type', 'application/json'], ['X-Content-Type-Options', 'nosniff'], ...headers] });
const refuse = (status: number, error: string) => json(status, { ok: false, error });

/** Trimmed and lower case. Dots and +tags stay, because they can belong to different people. Null if it can't be an email. */
export function normaliseEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.normalize('NFC').replace(/’/g, "'").trim().toLowerCase(); // Phone keyboards curl the apostrophe in o'brien@.
  // The first character can't start a spreadsheet formula, so exported emails are safe to open.
  const shape = /^[\p{L}\p{N}_][^\s@<>()[\]\\,;:"`\p{C}]{0,63}@(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+[\p{L}\p{N}-]{2,63}$/u;
  return email.length <= 254 && shape.test(email) && !email.includes('..') && !email.includes('.@') ? email : null;
}

export async function getCounts(env: Env): Promise<Response> {
  if (!env.rpc) return refuse(503, 'unavailable');
  try {
    const { joined, challenges, helped } = await env.rpc<PublicCounts>('challenge_public_counts');
    if (![joined, challenges, helped].every(Number.isInteger)) throw new DbError('bad_counts');
    // Shared by everyone for up to a minute, so a busy day doesn't become a busy database.
    return json(200, { joined, challenges, helped }, [['Cache-Control', 'public, max-age=0, s-maxage=60']]);
  } catch (error) {
    log('counts', error instanceof DbError ? error.code : 'error');
    return refuse(503, 'unavailable');
  }
}

export async function postAction(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request) || !request.headers.get('content-type')?.startsWith('application/json')) return refuse(403, 'forbidden');
  const text = await request.text();
  if (text.length > MAX_BODY) return refuse(413, 'invalid');
  const input = parse(text);
  if (!input) return refuse(400, 'invalid');
  if (!env.rpc) return refuse(503, 'unavailable');
  const ready = env as Env & { rpc: Rpc };
  try {
    const join = input.action === 'join';
    if (!(await allowed(ready, request, join ? 'join' : 'answer', join ? JOINS_PER_HOUR : ANSWERS_PER_HOUR))) {
      log(input.action, 'rate_limited');
      return refuse(429, 'slow_down');
    }
    const cookies = await run(input, request, ready);
    log(input.action, 'ok');
    return json(200, { ok: true }, [['Cache-Control', 'no-store'], ...cookies.map((c): [string, string] => ['Set-Cookie', c])]);
  } catch (error) {
    const code = error instanceof DbError ? error.code : 'error';
    log(input.action, code);
    // A challenge that isn't in the catalogue.
    return code === '23503' ? refuse(400, 'invalid') : refuse(503, 'unavailable');
  }
}

/** Checks every field and copies only the known ones. */
function parse(text: string): ChallengeRequest | null {
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  const { visit } = body ?? {};
  if (typeof visit !== 'string' || !/^[\w-]{20,64}$/.test(visit)) return null;
  switch (body.action) {
    case 'join': {
      const email = normaliseEmail(body.email);
      if (!email || typeof body.updates !== 'boolean' || !isOneOf(SOURCES, body.source)) return null;
      const completed = (Array.isArray(body.completed) ? body.completed : []).filter(isChallengeId).slice(0, 30);
      return { visit, action: 'join', email, updates: body.updates, source: body.source, completed, fax: body.fax ? 'filled' : '' };
    }
    case 'complete':
      return isChallengeId(body.challenge) ? { visit, action: 'complete', challenge: body.challenge } : null;
    case 'feedback': {
      if (!isChallengeId(body.challenge) || !isOneOf(USEFUL, body.useful)) return null;
      if (body.comment === undefined) return { visit, action: 'feedback', challenge: body.challenge, useful: body.useful };
      if (typeof body.comment !== 'string') return null;
      // Postgres can't store NUL. Other control characters, apart from line breaks, only cause trouble.
      const comment = body.comment.replace(/[^\P{Cc}\n]/gu, '').trim();
      return [...comment].length <= COMMENT_MAX ? { visit, action: 'feedback', challenge: body.challenge, useful: body.useful, comment } : null;
    }
    case 'real-work':
      return isChallengeId(body.challenge) && isOneOf(REAL_WORK, body.answer) ? { visit, action: 'real-work', challenge: body.challenge, answer: body.answer } : null;
    case 'leave':
      return { visit, action: 'leave' };
    default:
      return null;
  }
}

/** Does what was asked, and returns the cookies to set. */
async function run(input: ChallengeRequest, request: Request, { rpc, email, sign }: Env & { rpc: Rpc }): Promise<string[]> {
  const token = (name: string) => {
    const value = readCookie(request, name);
    return value && /^[0-9a-f]{64}$/.test(value) ? value : null;
  };
  const secret = (name: string, value: string, days = YEAR) => cookie(request, name, value, { path: PATH, days });
  const member = token(MEMBER_COOKIE);
  const memberHash = member && sha256(member);
  const state = readState(request.headers.get('cookie') ?? '');
  const remember = (next: BrowserState) => cookie(request, STATE_COOKIE, writeState(next), { path: '/', days: YEAR, readable: true });
  const done = (ids: string[]) => [...new Set([...state.done, ...ids])];

  switch (input.action) {
    case 'join': {
      // Signed with the server's key, so nobody can work it out from the email. A retry gets the same one.
      // A browser that has one keeps it, whatever happens: a change would show whether its first email was new.
      const keep = member ?? sign(`member\n${input.email}`, input.visit);
      if (!input.fax) {
        const { result, unsubscribe_token } = await rpc<{ result: 'new' | 'retry' | 'exists' | 'already_here'; unsubscribe_token?: string }>('challenge_join', {
          p_email: input.email, p_session_hash: sha256(keep), p_current_hash: memberHash, p_source: input.source, p_updates: input.updates, p_completed: input.completed,
        });
        if (result === 'new' && input.updates && email) {
          await sendWelcome(email, {
            to: input.email, origin: new URL(request.url).origin, token: unsubscribe_token!,
            // Once a month at most, even for someone who leaves and joins again, so nobody can use this to flood an inbox.
            maySend: () => rpc<boolean>('challenge_take', { p_bucket: `welcome:${sign('welcome', input.email)}`, p_limit: 1, p_window_seconds: 30 * 86_400 }),
          });
        }
      }
      // An email that had already joined gets this same answer, and a token that opens nothing.
      return [secret(MEMBER_COOKIE, keep), remember({ ...state, joined: true, done: done(input.completed) })];
    }
    case 'complete':
      await rpc('challenge_complete', { p_session_hash: memberHash, p_challenge_id: input.challenge });
      return [remember({ ...state, done: done([input.challenge]) })];
    case 'feedback':
    case 'real-work': {
      const known = token(ANONYMOUS_COOKIE);
      const anonymous = known ?? (member ? null : sign('anonymous', input.visit));
      await rpc('challenge_answer', {
        p_session_hash: memberHash, p_browser_hash: anonymous && sha256(anonymous), p_challenge_id: input.challenge,
        p_useful: input.action === 'feedback' ? input.useful : null,
        p_comment: input.action === 'feedback' ? input.comment ?? null : null,
        p_real_work: input.action === 'real-work' ? input.answer : null,
      });
      const next = input.action === 'feedback'
        ? { ...state, useful: { ...state.useful, [input.challenge]: input.useful } }
        : { ...state, realWork: { ...state.realWork, [input.challenge]: input.answer } };
      return [remember(next), ...(anonymous && anonymous !== known ? [secret(ANONYMOUS_COOKIE, anonymous)] : [])];
    }
    case 'leave': {
      const anonymous = token(ANONYMOUS_COOKIE);
      if (memberHash || anonymous) await rpc('challenge_leave', { p_session_hash: memberHash, p_browser_hash: anonymous && sha256(anonymous) });
      return [secret(MEMBER_COOKIE, '', 0), secret(ANONYMOUS_COOKIE, '', 0), remember(emptyState())];
    }
  }
}
