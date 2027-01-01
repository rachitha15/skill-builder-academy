import { createHash, createHmac } from 'node:crypto';

/** One call to a database function. Throws DbError, which never carries the database's own message: it can quote an email. */
export type Rpc = <T = unknown>(name: string, args?: Record<string, unknown>) => Promise<T>;
export class DbError extends Error {
  constructor(readonly code: string) {
    super(`database: ${code}`);
  }
}

export function createRpc(url: string, key: string): Rpc {
  return async (name, args = {}) => {
    let response: Response;
    try {
      response = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/rpc/${name}`, {
        method: 'POST',
        // New secret keys (sb_secret_…) go in apikey only. The older service_role key is a JWT and needs both.
        headers: { apikey: key, 'Content-Type': 'application/json', ...(key.startsWith('eyJ') && { Authorization: `Bearer ${key}` }) },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(6_000),
      });
    } catch {
      throw new DbError('unreachable');
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { code?: unknown } | null;
      throw new DbError(typeof body?.code === 'string' ? body.code.slice(0, 20) : `http_${response.status}`);
    }
    return (response.status === 204 ? null : await response.json().catch(() => { throw new DbError('bad_response'); })) as never;
  };
}

export interface Env {
  /** Null until the two Supabase settings are present. Every endpoint then answers "unavailable". */
  rpc: Rpc | null;
  /** Null until a password of 16 characters or more is set. Nobody can sign in without one. */
  ownerPassword: string | null;
  /** Something was entered, but it's too short to use. Only for telling the owner what to fix. */
  ownerPasswordTooShort: boolean;
  /** Production or Preview, from Vercel. Each has its own settings. */
  environment: string;
  email: { apiKey: string; from: string } | null;
  /** Turns a value into one that can't be reversed or produced without the server's key. */
  sign: (purpose: string, value: string) => string;
}

export function readEnv(env: Record<string, string | undefined> = process.env): Env {
  const get = (name: string) => env[name]?.trim() || null;
  const url = get('CHALLENGE_SUPABASE_URL');
  const key = get('CHALLENGE_SUPABASE_SECRET_KEY');
  const password = get('CHALLENGE_OWNER_PASSWORD');
  const apiKey = get('CHALLENGE_EMAIL_API_KEY');
  const from = get('CHALLENGE_EMAIL_FROM');
  return {
    rpc: url && key ? createRpc(url, key) : null,
    ownerPassword: password && password.length >= 16 ? password : null,
    ownerPasswordTooShort: !!password && password.length < 16,
    environment: get('VERCEL_ENV') === 'production' ? 'Production' : 'Preview',
    email: apiKey && from ? { apiKey, from } : null,
    sign: (purpose, value) => createHmac('sha256', key ?? '').update(`${purpose}\n${value}`).digest('hex'),
  };
}

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
