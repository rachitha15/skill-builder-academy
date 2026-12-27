// Shared by the browser and the server functions in api/. Keep it free of React, the DOM and Node.

/** People who say a challenge helped with real work. That is the goal, not signups. */
export const GOAL = 100;
export const COMMENT_MAX = 500;

export const USEFUL = ['yes', 'somewhat', 'no'] as const;
export type Useful = (typeof USEFUL)[number];
export const REAL_WORK = ['not_yet', 'did_not_help', 'helped'] as const;
export type RealWork = (typeof REAL_WORK)[number];
export const SOURCES = ['homepage', 'reply-test'] as const;
export type Source = (typeof SOURCES)[number];

/** `visit` is a random ID made when the page loads. It makes sending the same thing again safe. */
export type ChallengeRequest = { visit: string } & (
  /** `fax` is a trap: people never see the field, so only bots fill it in. */
  | { action: 'join'; email: string; updates: boolean; source: Source; completed: string[]; fax: string }
  | { action: 'complete'; challenge: string }
  | { action: 'feedback'; challenge: string; useful: Useful; comment?: string }
  | { action: 'real-work'; challenge: string; answer: RealWork }
  | { action: 'leave' }
);

export interface PublicCounts { joined: number; challenges: number; helped: number }

export const isOneOf = <T extends string>(options: readonly T[], value: unknown): value is T => options.includes(value as T);
export const isChallengeId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value);

/** What this browser has done, so the page needn't ask again. It proves nothing: a separate, unreadable cookie does that. */
export interface BrowserState {
  joined: boolean;
  done: string[];
  useful: Record<string, Useful>;
  realWork: Record<string, RealWork>;
}
export const STATE_COOKIE = 'untutorial_challenge';
export const emptyState = (): BrowserState => ({ joined: false, done: [], useful: {}, realWork: {} });

const pick = <T extends string>(options: readonly T[], value: unknown): Record<string, T> =>
  Object.fromEntries(Object.entries(value ?? {}).filter(([id, answer]) => isChallengeId(id) && isOneOf(options, answer)).slice(0, 30)) as Record<string, T>;

/** Reads the value out of a Cookie header or document.cookie. Anything unexpected counts as nothing. */
export function readState(cookies: string): BrowserState {
  try {
    const raw = cookies.split(/;\s*/).find((c) => c.startsWith(`${STATE_COOKIE}=`))!.slice(STATE_COOKIE.length + 1);
    const saved = JSON.parse(decodeURIComponent(raw));
    return {
      joined: saved.joined === true,
      done: (Array.isArray(saved.done) ? saved.done : []).filter(isChallengeId).slice(0, 30),
      useful: pick(USEFUL, saved.useful),
      realWork: pick(REAL_WORK, saved.realWork),
    };
  } catch {
    return emptyState();
  }
}
export const writeState = (state: BrowserState): string => encodeURIComponent(JSON.stringify(state));
