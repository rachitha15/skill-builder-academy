// On when VITE_REPLY_TEST_ANALYTICS is "true". Only the allowlisted labels below can leave the
// page: no IDs, message text, URLs or anything a person typed.
import type { TestState } from './state-machine';
import { VOTES } from './state-machine';
import { COMBINATIONS, PREFERENCES, combinationOf } from './core';
import { ANALYTICS_ENABLED } from './config';

export const EVENTS = [
  'start', 'feedback_selected', 'first_rewrite_seen', 'transfer_seen', 'preference_vote', 'instructions_copied', 'usefulness_rated',
] as const;
export type EventName = (typeof EVENTS)[number];

const SOURCES = ['instagram', 'linkedin', 'youtube', 'direct', 'other'] as const;
const DURATIONS = ['under-30s', '30-60s', '60-90s', '90-180s', 'over-180s'] as const;
export const RATINGS = ['yes', 'somewhat', 'no'] as const;
export type Source = (typeof SOURCES)[number];
export type Rating = (typeof RATINGS)[number];

// "none" is the drafts' name for no preferences, which here means the learner kept the draft.
const FEEDBACK = [...PREFERENCES, 'as_is'] as const;
const CHOICES = [...COMBINATIONS.filter((c) => c !== 'none'), 'as_is'];
export const choiceLabel = (s: TestState): string => (s.asIs ? 'as_is' : combinationOf(s.preferences));

export interface EventInput {
  feedback?: (typeof FEEDBACK)[number];
  choices?: string;
  vote?: (typeof VOTES)[number];
  rating?: Rating;
  source?: Source;
  durationBucket?: (typeof DURATIONS)[number];
}
export type EventPayload = Record<string, string | number>;
export type Transport = (event: EventName, payload: EventPayload) => void | Promise<void>;

const ALLOWED: Record<keyof EventInput, readonly string[]> = {
  feedback: FEEDBACK, choices: CHOICES, vote: VOTES, rating: RATINGS, source: SOURCES, durationBucket: DURATIONS,
};

export function sanitize(input: EventInput): EventPayload {
  const payload: EventPayload = { schemaVersion: 3 };
  for (const key of Object.keys(ALLOWED) as (keyof EventInput)[]) {
    const value = input[key];
    if (value !== undefined && ALLOWED[key].includes(value)) payload[key] = value;
  }
  return payload;
}

export function durationBucket(ms: number): (typeof DURATIONS)[number] {
  const s = ms / 1000;
  return s < 30 ? 'under-30s' : s < 60 ? '30-60s' : s < 90 ? '60-90s' : s <= 180 ? '90-180s' : 'over-180s';
}

/** Reduces a campaign link to one of a few labels. The raw query string is not kept. */
export function sourceFrom(search: string): Source {
  const params = new URLSearchParams(search);
  const raw = (params.get('source') ?? params.get('utm_source') ?? '').toLowerCase();
  if (!raw) return 'direct';
  return SOURCES.find((source) => source === raw) ?? 'other';
}

export function createAnalytics(options: { enabled: boolean; transport: Transport }) {
  return {
    enabled: options.enabled,
    track(event: EventName, input: EventInput = {}): void {
      if (!options.enabled || !EVENTS.includes(event)) return;
      try {
        void Promise.resolve(options.transport(event, sanitize(input))).catch(() => undefined);
      } catch {
        // Measurement must never interrupt learning.
      }
    },
  };
}
export type Analytics = ReturnType<typeof createAnalytics>;

/** Each step gets an address of its own, with at most one detail: "/reply-test/vote/with". */
const DETAIL: Record<EventName, [step: string, detail?: keyof EventInput]> = {
  start: ['start', 'source'],
  feedback_selected: ['feedback', 'feedback'],
  first_rewrite_seen: ['rewrite-seen'],
  transfer_seen: ['second-email', 'durationBucket'],
  preference_vote: ['vote', 'vote'],
  instructions_copied: ['copied'],
  usefulness_rated: ['useful', 'rating'],
};
export function stepPath(event: EventName, payload: EventPayload): string {
  const [step, detail] = DETAIL[event];
  return ['/reply-test', step, ...(detail && payload[detail] ? [payload[detail]] : [])].join('/');
}

/**
 * Sends each step as a page view to the Vercel Analytics the site already uses. Its custom
 * events need a paid plan, and page views don't.
 *
 * The address is changed for this one view only. Passing `path` with the view would be
 * shorter, but Vercel's script keeps that path and gives it to every later page too.
 */
export const vercelTransport: Transport = (event, payload) => sendPageView(stepPath(event, payload));

export function sendPageView(path: string): void {
  const url = window.location.origin + path;
  window.va?.('beforeSend', (view: { url: string }) => ({ ...view, url }));
  window.va?.('pageview', {});
  window.va?.('beforeSend', (view: { url: string }) => view);
}

export const analytics = createAnalytics({ enabled: ANALYTICS_ENABLED, transport: vercelTransport });
