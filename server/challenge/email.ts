import type { Env } from './env.js';
import { log } from './http.js';

const SITE = 'https://www.untutorial.in';
export const unsubscribeUrl = (origin: string, token: string) => `${origin}/api/unsubscribe?t=${token}`;

/**
 * One welcome email, only to people who ticked the box, and only if an email service is set up
 * (docs/challenge/README.md). A failure never affects the signup, and the page never says an email was sent.
 */
export async function sendWelcome(settings: NonNullable<Env['email']>, { to, origin, token, maySend }: {
  to: string;
  /** The site they joined on, because its database is the one that knows this token. */
  origin: string;
  token: string;
  maySend: () => Promise<boolean>;
}): Promise<void> {
  const stop = unsubscribeUrl(origin, token);
  const send = () => fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${settings.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: settings.from,
      to: [to],
      subject: 'You’re in the 90-day AI challenge',
      text: `Hi,\n\nThank you for joining. Pip, my AI intern, is pleased too, and will probably say so at length.\n\nChallenge #1 takes about a minute:\n${SITE}/reply-test\n\nI’ll email you when there’s a new one.\n\nRachitha\n\nStop these emails, or delete your email if you didn’t sign up:\n${stop}\n`,
      headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    }),
    signal: AbortSignal.timeout(5_000),
  }).then((r) => (r.ok ? 'ok' : `http_${r.status}`));
  const sending = maySend().then((ok) => (ok ? send() : 'already_sent')).then((outcome) => log('welcome_email', outcome), () => log('welcome_email', 'failed'));

  // Finish after replying, so the wait doesn't show whether an email was new. This is what @vercel/functions' waitUntil does.
  const context = (globalThis as Record<symbol, { get?: () => { waitUntil?: (p: Promise<unknown>) => void } | undefined } | undefined>)[Symbol.for('@vercel/request-context')]?.get?.();
  if (context?.waitUntil) context.waitUntil(sending);
  else await sending;
}
