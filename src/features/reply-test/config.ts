import type { Provider } from './core';
import { PROVIDERS } from './core';

// Public build-time settings. Both default to off. Never put a secret in a VITE_ variable.

/** The provider named to the learner before anything is sent. Unset means no AI option is shown. */
export const STYLE_PROVIDER: Provider | null = PROVIDERS.find((p) => p === import.meta.env.VITE_REPLY_TEST_STYLE_PROVIDER) ?? null;
export const ANALYTICS_ENABLED = import.meta.env.VITE_REPLY_TEST_ANALYTICS === 'true';
