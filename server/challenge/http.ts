import type { Env } from './env.js';

export const MAX_BODY = 8_000;
const LOCAL = ['localhost', '127.0.0.1'];

/** Browsers send Origin with every POST and pages can't fake it, so another site can't act for a visitor. */
export function sameOrigin(request: Request): boolean {
  try {
    return new URL(request.headers.get('origin') ?? '').host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export function readCookie(request: Request, name: string): string | null {
  const found = (request.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  return found ? found.slice(name.length + 1) : null;
}

export function cookie(request: Request, name: string, value: string, options: { path: string; days: number; readable?: boolean; strict?: boolean }): string {
  return [
    `${name}=${value}`, `Path=${options.path}`, `Max-Age=${Math.round(options.days * 86_400)}`, `SameSite=${options.strict ? 'Strict' : 'Lax'}`,
    ...(options.readable ? [] : ['HttpOnly']),
    ...(LOCAL.includes(new URL(request.url).hostname) ? [] : ['Secure']),
  ].join('; ');
}

/** Vercel sets these headers itself and drops any the visitor sends. IPv6 is cut to the block one connection gets. */
function address(request: Request): string {
  const ip = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
  if (!ip.includes(':') || ip.includes('.')) return ip;
  // Write out the zeros that "::" stands for, or part of the visitor's own half would count as the block.
  const [head, tail = []] = ip.split('::').map((half) => half.split(':').filter(Boolean));
  const zeros = Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0');
  return [...head, ...zeros, ...tail].slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':');
}

/** True if this address may do this again within the hour. Throws if the database can't say. */
export function allowed(env: Env & { rpc: NonNullable<Env['rpc']> }, request: Request, kind: string, perHour: number): Promise<boolean> {
  return env.rpc('challenge_take', { p_bucket: `${kind}:${env.sign('address', address(request))}`, p_limit: perHour, p_window_seconds: 3_600 });
}

export function log(op: string, outcome: string): void {
  console.log(JSON.stringify({ service: 'challenge', op, outcome }));
}

export const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A small page with no scripts. `body` must already be escaped. */
export function htmlPage(title: string, body: string, init: { status?: number; headers?: [string, string][] } = {}): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#0a0a0a;color:#fafafa;font:16px/1.5 system-ui,sans-serif}main{max-width:64rem;margin:0 auto;padding:1.5rem 1.25rem 4rem}
h1{font-size:1.6rem;line-height:1.2}h2{font-size:1.15rem;margin:2.5rem 0 .75rem}p{max-width:65ch}small,.dim{color:#a3a3a3}a{color:inherit}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.95rem}th,td{text-align:left;padding:.55rem .9rem .55rem 0;border-bottom:1px solid #2a2a2a;vertical-align:top}th{color:#a3a3a3;font-weight:500}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}td.date{white-space:nowrap}td.wrap{overflow-wrap:anywhere;min-width:14rem;white-space:pre-wrap}
input{font:inherit;width:100%;max-width:24rem;padding:.7rem .8rem;border:1px solid #525252;border-radius:6px;background:#171717;color:inherit}label{display:block;margin-bottom:.4rem}
button,.button{display:inline-flex;align-items:center;min-height:44px;font:inherit;font-weight:700;padding:.5rem 1.1rem;border-radius:6px;border:1px solid transparent;background:#ff7132;color:#0a0a0a;text-decoration:none;cursor:pointer}
button.plain,.button.plain{background:none;border-color:#525252;color:#fafafa}:focus-visible{outline:2px solid #ff7132;outline-offset:3px}form{margin:1rem 0}.row{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center}.row form{margin:0}
</style></head><body><main>${body}</main></body></html>`;
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff',
    // Keeps the address, which can hold an unsubscribe code, away from other sites. "no-referrer" would blank Origin on our own forms.
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  });
  for (const [name, value] of init.headers ?? []) headers.append(name, value);
  return new Response(html, { status: init.status ?? 200, headers });
}
