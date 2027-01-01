import { useMemo, useSyncExternalStore } from 'react';
import { newId } from '@/features/reply-test/new-id';
import type { BrowserState, ChallengeRequest, PublicCounts, Source } from './contract';
import { STATE_COOKIE, readState } from './contract';

const URL = '/api/challenge';
export type Result = 'ok' | 'invalid' | 'slow_down' | 'failed';
type Action = ChallengeRequest extends infer R ? (R extends { visit: string } ? Omit<R, 'visit'> : never) : never;

// Kept from just before joining until the server confirms it. If the reply is lost, even a reload can try again as the same browser.
const PENDING = 'untutorial-joining';
const pending = {
  read: () => { try { return localStorage.getItem(PENDING); } catch { return null; } },
  write: (id: string | null) => { try { if (id) localStorage.setItem(PENDING, id); else localStorage.removeItem(PENDING); } catch { /* Storage can be blocked. */ } },
};
const visit = pending.read() ?? newId();
/** Finished since the page loaded. Someone who finishes and then joins gets the credit. */
const finished = new Set<string>();

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const snapshot = () => {
  try {
    return document.cookie.split(/;\s*/).find((c) => c.startsWith(`${STATE_COOKIE}=`)) ?? '';
  } catch {
    return ''; // Cookies can be blocked outright.
  }
};
/** What this browser has already done. Read from a cookie the server sets, so it needs no request. */
export function useBrowserState(): BrowserState {
  const raw = useSyncExternalStore(subscribe, snapshot);
  return useMemo(() => readState(raw), [raw]);
}

async function post(action: Action, timeoutMs: number): Promise<Result> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeoutMs);
  try {
    const response = await fetch(URL, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visit, ...action }),
      signal: stop.signal,
    });
    // Check the body too: where there is no API, the site answers any address with its own page.
    const body = await response.json().catch(() => null);
    if (response.ok && body?.ok === true) return 'ok';
    return response.status === 429 ? 'slow_down' : response.status === 400 ? 'invalid' : 'failed';
  } catch {
    return 'failed';
  } finally {
    clearTimeout(timer);
    listeners.forEach((listener) => listener());
  }
}

// One at a time: each reply rewrites the same cookie, so two at once could undo each other.
let queue: Promise<unknown> = Promise.resolve();
/** Never throws. */
export function send(action: Action, timeoutMs = 12_000): Promise<Result> {
  const result = queue.then(() => post(action, timeoutMs));
  queue = result;
  return result;
}

let joinFailed = false;
export const lastJoinFailed = () => joinFailed;

export async function join(details: { email: string; updates: boolean; source: Source; fax: string }): Promise<Result> {
  pending.write(visit);
  const result = await send({ action: 'join', ...details, completed: [...finished] });
  if (result === 'ok') pending.write(null);
  joinFailed = result === 'failed';
  return result;
}

/** Called when someone reaches the end. Only people who joined are recorded, and nothing waits for it. */
export function finish(challenge: string): void {
  finished.add(challenge);
  const state = readState(snapshot());
  if (state.joined && !state.done.includes(challenge)) void send({ action: 'complete', challenge }, 5_000);
}

/** Null if the numbers can't be trusted right now. */
export async function getCounts(): Promise<PublicCounts | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10_000);
  try {
    const response = await fetch(URL, { signal: stop.signal });
    const counts = response.ok ? await response.json() : null;
    return [counts?.joined, counts?.challenges, counts?.helped].every((n) => Number.isInteger(n) && n >= 0) ? counts : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
