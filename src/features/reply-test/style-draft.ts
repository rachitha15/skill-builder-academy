import type { StyleInput, StylePreferences, StyleProfile } from './core';
import { DEFAULT_PREFERENCES, buildTemplateProfile } from './core';

/** Everything on the style screen. Kept in memory only: typed text is never saved or logged. */
export interface StyleDraft {
  preferences: StylePreferences;
  dislikes: string;
  rules: string;
  samples: [string, string];
  /** From the model, and only for exactly the input it was made from. */
  model: { goal: StyleInput['goal']; profile: StyleProfile } | null;
  failure: 'busy' | 'unavailable' | null;
  /** The learner's own edits to the instructions. */
  edited: string | null;
}
export const EMPTY_STYLE: StyleDraft = { preferences: DEFAULT_PREFERENCES, dislikes: '', rules: '', samples: ['', ''], model: null, failure: null, edited: null };

export const styleInputOf = (d: StyleDraft, goal: StyleInput['goal']): StyleInput => ({
  goal, preferences: d.preferences, dislikes: d.dislikes.trim(), rules: d.rules.trim(), samples: d.samples.map((s) => s.trim()).filter(Boolean),
});
export const profileOf = (d: StyleDraft, goal: StyleInput['goal']): StyleProfile => d.model?.goal === goal ? d.model.profile : buildTemplateProfile(styleInputOf(d, goal));
/** Nothing chosen or typed yet, so the instructions are only our defaults. */
export const isUntouched = (d: StyleDraft): boolean =>
  d.edited === null && d.model === null && d.dislikes === '' && d.rules === '' && d.samples.every((s) => !s.trim()) && JSON.stringify(d.preferences) === JSON.stringify(DEFAULT_PREFERENCES);
export const instructionsOf = (d: StyleDraft, goal: StyleInput['goal']): string => d.edited ?? profileOf(d, goal).instructions;
