import type { DraftPair, Preference, Provider } from './core';
import { checkDraft, draftResponseSchema } from './core';

/** Asks a real model for both drafts, once, after the learner presses the button that names it. */
export interface LiveDrafts {
  provider: Provider;
  write(preferences: Preference[], sessionId: string, signal: AbortSignal): Promise<DraftPair>;
}

export type LiveFailure = 'busy' | 'unavailable';
export class LiveError extends Error {
  constructor(readonly reason: LiveFailure) {
    super(reason);
    this.name = 'LiveError';
  }
}

export interface LiveOptions {
  provider: Provider;
  baseUrl: string;
  publishableKey: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export function createLiveDrafts({ provider, baseUrl, publishableKey, timeoutMs = 20_000, ...rest }: LiveOptions): LiveDrafts {
  const doFetch: typeof fetch = rest.fetch ?? ((input, init) => fetch(input, init));
  return {
    provider,
    async write(preferences, sessionId, signal) {
      const controller = new AbortController();
      const abort = () => controller.abort();
      if (signal.aborted) abort();
      signal.addEventListener('abort', abort);
      const timer = setTimeout(abort, timeoutMs);
      try {
        const response = await doFetch(`${baseUrl}/functions/v1/reply-test/drafts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: publishableKey },
          body: JSON.stringify({ sessionId, provider, preferences }),
          signal: controller.signal,
        });
        if (!response.ok) {
          await response.body?.cancel().catch(() => undefined);
          throw new LiveError(response.status === 429 ? 'busy' : 'unavailable');
        }
        const parsed = draftResponseSchema.safeParse(await response.json());
        if (!parsed.success || parsed.data.provider !== provider) throw new LiveError('unavailable');
        // Checked again here, so nothing unchecked can reach the screen.
        const without = checkDraft(parsed.data.without);
        const withThem = checkDraft(parsed.data.with);
        if (without.ok === false || withThem.ok === false) throw new LiveError('unavailable');
        return { without: without.value, with: withThem.value };
      } catch (error) {
        throw error instanceof LiveError ? error : new LiveError('unavailable');
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
      }
    },
  };
}
