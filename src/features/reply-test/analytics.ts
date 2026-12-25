// Off by default. When switched on, only the allowlisted values below can leave the
// page: no message text, tokens, URLs or anything a person typed.
import type { DecisionId, ErrorCode, Mode, RoleId, RoundNumber } from './core';
import { DECISION_IDS, ERROR_CODES, MODES, ROLE_IDS } from './core';
import { ANALYTICS_ENABLED } from './config';

export const EVENTS = [
  'landing_viewed', 'test_started', 'scenario_viewed', 'audit_expanded', 'decision_submitted', 'result_viewed', 'playbook_viewed',
  'playbook_copied', 'playbook_downloaded', 'transfer_started', 'transfer_completed', 'restart', 'fallback_shown', 'error_shown', 'usefulness_selected',
] as const;
export type EventName = (typeof EVENTS)[number];

const SOURCES = ['instagram', 'linkedin', 'direct', 'other'] as const;
const DURATIONS = ['<30s', '30-90s', '90-180s', '180-300s', '>300s'] as const;
const USEFULNESS = ['yes', 'somewhat', 'no'] as const;
export type Source = (typeof SOURCES)[number];
export type Usefulness = (typeof USEFULNESS)[number];

export interface EventInput {
  exerciseId: string;
  roundNumber?: RoundNumber;
  roleId?: RoleId;
  mode?: Mode;
  decisionId?: DecisionId;
  errorCode?: ErrorCode;
  usefulness?: Usefulness;
  source?: Source;
  durationBucket?: (typeof DURATIONS)[number];
}
export type EventPayload = Record<string, string | number>;
export type Transport = (event: EventName, payload: EventPayload) => void | Promise<void>;

const ALLOWED: Record<Exclude<keyof EventInput, 'exerciseId'>, readonly (string | number)[]> = {
  roundNumber: [1, 2], roleId: ROLE_IDS, mode: MODES, decisionId: DECISION_IDS, errorCode: ERROR_CODES,
  usefulness: USEFULNESS, source: SOURCES, durationBucket: DURATIONS,
};
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function sanitize(input: EventInput): EventPayload | null {
  if (!UUID.test(input.exerciseId)) return null;
  const payload: EventPayload = { schemaVersion: 1, exerciseId: input.exerciseId };
  for (const key of Object.keys(ALLOWED) as (keyof typeof ALLOWED)[]) {
    const value = input[key];
    if (value !== undefined && ALLOWED[key].includes(value)) payload[key] = value;
  }
  return payload;
}

export function durationBucket(ms: number): (typeof DURATIONS)[number] {
  const s = ms / 1000;
  return s < 30 ? '<30s' : s < 90 ? '30-90s' : s < 180 ? '90-180s' : s <= 300 ? '180-300s' : '>300s';
}

/** Reduces a campaign link to one of four labels. The raw query string is not kept. */
export function sourceFrom(search: string): Source {
  const params = new URLSearchParams(search);
  const raw = (params.get('source') ?? params.get('utm_source') ?? '').toLowerCase();
  if (!raw) return 'direct';
  return raw === 'instagram' || raw === 'linkedin' || raw === 'direct' ? raw : 'other';
}

const VIEW_EVENTS: readonly EventName[] = ['landing_viewed', 'scenario_viewed', 'audit_expanded', 'result_viewed', 'playbook_viewed', 'transfer_completed'];

export function createAnalytics(options: { enabled: boolean; transport: Transport }) {
  const seen = new Set<string>();
  return {
    enabled: options.enabled,
    track(event: EventName, input: EventInput): void {
      if (!options.enabled || !EVENTS.includes(event)) return;
      const payload = sanitize(input);
      if (!payload) return;
      if (VIEW_EVENTS.includes(event)) {
        const key = `${event}:${payload.exerciseId}:${payload.roundNumber ?? 0}`;
        if (seen.has(key)) return;
        seen.add(key);
      }
      try {
        void Promise.resolve(options.transport(event, payload)).catch(() => undefined);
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
