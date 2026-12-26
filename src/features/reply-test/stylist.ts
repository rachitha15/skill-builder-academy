import type { Provider, StyleInput, StyleProfile } from './core';
import { checkModelProfile, styleResponseSchema } from './core';

/** Sends one request, once, after the learner has agreed to the named provider. */
export interface Stylist {
  provider: Provider;
  personalize(input: StyleInput, sessionId: string, signal: AbortSignal): Promise<StyleProfile>;
}

export type StylistFailure = 'busy' | 'unavailable';
export class StylistError extends Error {
  constructor(readonly reason: StylistFailure) {
    super(reason);
    this.name = 'StylistError';
  }
}

export interface StylistOptions {
  provider: Provider;
  baseUrl: string;
  publishableKey: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export function createStylist({ provider, baseUrl, publishableKey, timeoutMs = 20_000, ...rest }: StylistOptions): Stylist {
  const doFetch: typeof fetch = rest.fetch ?? ((input, init) => fetch(input, init));
  return {
    provider,
    async personalize(input, sessionId, signal) {
      const controller = new AbortController();
      const abort = () => controller.abort();
      if (signal.aborted) abort();
      signal.addEventListener('abort', abort);
      const timer = setTimeout(abort, timeoutMs);
      try {
        const response = await doFetch(`${baseUrl}/functions/v1/reply-test/style`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: publishableKey },
          body: JSON.stringify({ sessionId, provider, ...input }),
          signal: controller.signal,
        });
        if (!response.ok) {
          await response.body?.cancel().catch(() => undefined);
          throw new StylistError(response.status === 429 ? 'busy' : 'unavailable');
        }
        const parsed = styleResponseSchema.safeParse(await response.json());
        if (!parsed.success || parsed.data.provider !== provider) throw new StylistError('unavailable');
        // Checked again here, so nothing unchecked can reach the screen.
        const checked = checkModelProfile(parsed.data, input);
        if (checked.ok === false) throw new StylistError('unavailable');
        return checked.value;
      } catch (error) {
        throw error instanceof StylistError ? error : new StylistError('unavailable');
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
      }
    },
  };
}
