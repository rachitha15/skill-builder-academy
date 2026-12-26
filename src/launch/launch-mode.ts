export const LAUNCH_MODES = ['full', 'reply-test'] as const;
export type LaunchMode = (typeof LAUNCH_MODES)[number];

/** Reads VITE_LAUNCH_MODE. A typo or a blank value stops the build, so it can't quietly reopen the courses. */
export function parseLaunchMode(value: string | undefined): LaunchMode {
  const mode = (value ?? 'full').trim();
  if ((LAUNCH_MODES as readonly string[]).includes(mode)) return mode as LaunchMode;
  throw new Error(`VITE_LAUNCH_MODE is "${mode}". Use one of: ${LAUNCH_MODES.join(', ')}.`);
}
