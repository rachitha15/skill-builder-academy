import type { Env } from './env.js';
import { STATE_COOKIE } from '../../src/features/challenge/contract.js';
import { cookie, escapeHtml, htmlPage, log } from './http.js';
import { MEMBER_COOKIE, PATH } from './public.js';

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const tokenOf = (request: Request) => {
  const token = new URL(request.url).searchParams.get('t') ?? '';
  return UUID.test(token) ? token : null;
};
const badLink = () => htmlPage('Link not recognised', '<h1>This link doesn’t work</h1><p>It may be incomplete, or that signup has already been deleted.</p>', { status: 404 });
const failed = () => htmlPage('Not saved', '<h1>That didn’t save</h1><p>Something went wrong on our side. Please open the link from your email again in a few minutes.</p>', { status: 503 });

/** Only asks. Mail apps open links by themselves, so opening one must not change anything. */
export function getUnsubscribe(request: Request): Response {
  const token = tokenOf(request);
  if (!token) return badLink();
  const button = (action: string, label: string, plain = '') =>
    `<form method="post" action="?t=${escapeHtml(token)}"><button class="${plain}" name="action" value="${action}">${label}</button></form>`;
  return htmlPage('Challenge emails', `<h1>Stop challenge emails?</h1><p>You’ll stay in the 90-day challenge, but I won’t email you about it.</p>${button('stop', 'Stop emails')}<h2>Or leave completely</h2><p>This deletes your email and the answers saved with it. It can’t be undone.</p>${button('delete', 'Delete my email and answers', 'plain')}`);
}

/** Needs no Origin check: the code in the link is the proof, and mail apps post here themselves (one-click unsubscribe). */
export async function postUnsubscribe(request: Request, env: Env): Promise<Response> {
  const token = tokenOf(request);
  if (!token) return badLink();
  if (!env.rpc) return failed();
  const remove = new URLSearchParams((await request.text()).slice(0, 500)).get('action') === 'delete';
  try {
    const found = await env.rpc<boolean>('challenge_unsubscribe', { p_token: token, p_delete: remove });
    log('unsubscribe', found ? 'ok' : 'unknown');
    if (!found) return badLink();
  } catch {
    log('unsubscribe', 'error');
    return failed();
  }
  return remove
    ? htmlPage('Deleted', '<h1>Deleted</h1><p>Your email and the answers saved with it are gone. You can still use every challenge without joining.</p><p class="dim">A rating you gave before joining isn’t linked to your email, so I can’t find it from here. If a page still says you’ve joined, press Leave there. That deletes everything sent from that browser.</p>', {
        // So this browser doesn't go on saying it has joined.
        headers: [['Set-Cookie', cookie(request, MEMBER_COOKIE, '', { path: PATH, days: 0 })], ['Set-Cookie', cookie(request, STATE_COOKIE, '', { path: '/', days: 0, readable: true })]],
      })
    : htmlPage('Emails stopped', '<h1>Done. No more challenge emails.</h1><p>You’re still in the challenge, and every challenge stays free.</p>');
}
