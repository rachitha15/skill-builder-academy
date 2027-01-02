// Anonymous page views through the Vercel Analytics the site already uses, like the Reply Test's.
// Every address is built from the fixed labels below: never an ID, or anything a person typed.
import { ANALYTICS_ENABLED } from '@/features/reply-test/config';
import { sendPageView, sourceFrom } from '@/features/reply-test/analytics';
import { ASKS, CHECKS, OUTCOMES, REASONS } from './sources';
import { SCREENS } from './state';
import { STARTER_FILES, TASKS } from './workflow';

const DURATIONS = ['under-2m', '2-3m', '3-4m', '4-6m', 'over-6m'] as const;
const DETAILS = {
  start: ['instagram', 'linkedin', 'youtube', 'direct', 'other'],
  asked: ASKS,
  'briefing-seen': null,
  'source-opened': SCREENS,
  'update-applied': null,
  decision: REASONS,
  'scenario-tried': OUTCOMES,
  'scenario-solved': null,
  'scenario-check': CHECKS,
  workflow: TASKS,
  copied: TASKS,
  complete: DURATIONS,
  files: [...STARTER_FILES.map((f) => f.id), 'prompt', 'pasted', 'pasted-update'],
  feedback: null,
} as const satisfies Record<string, readonly string[] | null>;
export type EventName = keyof typeof DETAILS;

export const eventPath = (event: EventName, detail?: string): string | null => {
  const allowed: readonly string[] | null = DETAILS[event];
  if (!allowed) return `/briefing-test/${event}`;
  return detail && allowed.includes(detail) ? `/briefing-test/${event}/${detail}` : null;
};

export function durationOf(ms: number): (typeof DURATIONS)[number] {
  const minutes = ms / 60_000;
  return minutes < 2 ? 'under-2m' : minutes < 3 ? '2-3m' : minutes < 4 ? '3-4m' : minutes <= 6 ? '4-6m' : 'over-6m';
}
export const arrivalSource = () => sourceFrom(window.location.search);

export function createTracker(enabled: boolean, send: (path: string) => void) {
  const counted = new Set<string>();
  return {
    enabled,
    /** Once per run for each address, however often someone goes back and forth. */
    track(run: number, event: EventName, detail?: string): void {
      const path = eventPath(event, detail);
      if (!enabled || !path || counted.has(`${run}:${path}`)) return;
      counted.add(`${run}:${path}`);
      try {
        send(path);
      } catch {
        // Measurement must never interrupt learning.
      }
    },
  };
}
export type Tracker = ReturnType<typeof createTracker>;
export const tracker = createTracker(ANALYTICS_ENABLED, sendPageView);
