// Public build-time flags. Both default to off. Never put a secret in a VITE_ variable.
export const LIVE_ENABLED = import.meta.env.VITE_REPLY_TEST_LIVE === 'true';
export const ANALYTICS_ENABLED = import.meta.env.VITE_REPLY_TEST_ANALYTICS === 'true';
