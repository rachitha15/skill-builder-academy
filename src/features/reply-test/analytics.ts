// Off by default. When switched on, only the allowlisted labels below can leave the
// page: no IDs, message text, URLs or anything a person typed.
import type { GoalId, RoleId } from './core';
import { GOAL_IDS, ROLE_IDS } from './core';
import { ANALYTICS_ENABLED } from './config';

export const EVENTS = [
  'test_viewed', 'line_answered', 'result_viewed', 'card_viewed', 'card_copied', 'style_opened', 'style_copied',
  'style_personalized', 'check_opened', 'check_answered', 'setup_opened', 'workflow_copied', 'restart',
] as const;
export type EventName = (typeof EVENTS)[number];

const SOURCES = ['instagram', 'linkedin', 'direct', 'other'] as const;
const DURATIONS = ['<30s', '30-60s', '60-90s', '90-180s', '>180s'] as const;
const ANSWERS = ['caught', 'missed', 'unsure', 'skipped'] as const;
const METHODS = ['template', 'model'] as const;
export type Source = (typeof SOURCES)[number];
export type AnswerKind = (typeof ANSWERS)[number];

export interface EventInput {
  answer?: AnswerKind;
  goalId?: GoalId;
  roleId?: RoleId;
  method?: (typeof METHODS)[number];
  source?: Source;
  durationBucket?: (typeof DURATIONS)[number];
}
export type EventPayload = Record<string, string | number>;
export type Transport = (event: EventName, payload: EventPayload) => void | Promise<void>;

const ALLOWED: Record<keyof EventInput, readonly string[]> = {
  answer: ANSWERS, goalId: GOAL_IDS, roleId: ROLE_IDS, method: METHODS, source: SOURCES, durationBucket: DURATIONS,
};

export function sanitize(input: EventInput): EventPayload {
  const payload: EventPayload = { schemaVersion: 2 };
  for (const key of Object.keys(ALLOWED) as (keyof EventInput)[]) {
    const value = input[key];
    if (value !== undefined && ALLOWED[key].includes(value)) payload[key] = value;
  }
  return payload;
}

export function durationBucket(ms: number): (typeof DURATIONS)[number] {
  const s = ms / 1000;
  return s < 30 ? '<30s' : s < 60 ? '30-60s' : s < 90 ? '60-90s' : s <= 180 ? '90-180s' : '>180s';
}

/** Reduces a campaign link to one of four labels. The raw query string is not kept. */
export function sourceFrom(search: string): Source {
  const params = new URLSearchParams(search);
  const raw = (params.get('source') ?? params.get('utm_source') ?? '').toLowerCase();
  if (!raw) return 'direct';
  return raw === 'instagram' || raw === 'linkedin' || raw === 'direct' ? raw : 'other';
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

/** Uses the Vercel Analytics package the site already ships. */
const vercelTransport: Transport = async (event, payload) => {
  const { track } = await import('@vercel/analytics');
  track(`reply_test_${event}`, payload);
};

export const analytics = createAnalytics({ enabled: ANALYTICS_ENABLED, transport: vercelTransport });
