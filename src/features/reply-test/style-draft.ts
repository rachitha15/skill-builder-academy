import type { StyleInput, StylePreferences, StyleProfile } from './core';
import { DEFAULT_PREFERENCES, buildTemplateProfile } from './core';

/** Everything on the style screen. Kept in memory only: typed text is never saved or logged. */
export interface StyleDraft {
  preferences: StylePreferences;
  dislikes: string;
  rules: string;
  samples: [string, string];
  /** From the model, and only for exactly the input it was made from. */
  model: StyleProfile | null;
  failure: 'busy' | 'unavailable' | null;
  /** The learner's own edits to the instructions. */
  edited: string | null;
}
export const EMPTY_STYLE: StyleDraft = { preferences: DEFAULT_PREFERENCES, dislikes: '', rules: '', samples: ['', ''], model: null, failure: null, edited: null };

export const styleInputOf = (d: StyleDraft, goal: StyleInput['goal']): StyleInput => ({
  goal, preferences: d.preferences, dislikes: d.dislikes.trim(), rules: d.rules.trim(), samples: d.samples.map((s) => s.trim()).filter(Boolean),
});
export const profileOf = (d: StyleDraft, goal: StyleInput['goal']): StyleProfile => d.model ?? buildTemplateProfile(styleInputOf(d, goal));
export const instructionsOf = (d: StyleDraft, goal: StyleInput['goal']): string => d.edited ?? profileOf(d, goal).instructions;
