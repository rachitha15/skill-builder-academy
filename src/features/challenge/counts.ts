// Two anonymous page views, next to the Reply Test's own: who opened the join page and who joined,
// by where they came from. Only a fixed label is sent, never an email or the address they used.
import type { Source } from '@/features/reply-test/analytics';
import { sendPageView, sourceFrom } from '@/features/reply-test/analytics';
import { ANALYTICS_ENABLED } from '@/features/reply-test/config';

export const arrivedFrom = (): Source => sourceFrom(window.location.search);

/** Keeps the label when someone goes on to a challenge, so it is counted there too. */
export const withSource = (path: string): string => (arrivedFrom() === 'direct' ? path : `${path}?source=${arrivedFrom()}`);

const counted = new Set<string>();
/** Once for each time the site is opened. */
export function countStep(step: 'visit' | 'joined'): void {
  if (!ANALYTICS_ENABLED || counted.has(step)) return;
  counted.add(step);
  try {
    sendPageView(`/challenge/${step}/${arrivedFrom()}`);
  } catch {
    // Counting must never interrupt anything.
  }
}
