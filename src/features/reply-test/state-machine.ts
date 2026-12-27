import type { Preference } from './core';
import { MAX_PREFERENCES, PREFERENCES, inOrder } from './core';

export const SCREENS = ['meet', 'feedback', 'payoff', 'card'] as const;
export type Screen = (typeof SCREENS)[number];
export const CARD = SCREENS.indexOf('card');

/** Which of the two drafts on the third screen the learner would send. */
export const VOTES = ['with', 'without'] as const;
export type Vote = (typeof VOTES)[number];

export interface TestState {
  version: 3;
  position: number;
  /** Up to two, in the order they are shown. */
  preferences: Preference[];
  /** "I'm happy with this version". Never together with a preference. */
  asIs: boolean;
  vote: Vote | null;
  startedAt: number;
}

export type Action =
  | { type: 'TOGGLE'; preference: Preference }
  | { type: 'TOGGLE_AS_IS' }
  | { type: 'VOTE'; vote: Vote }
  | { type: 'GO_TO'; position: number }
  | { type: 'RESTART'; now: number };

export const screenAt = (position: number): Screen => SCREENS[position] ?? 'meet';

export function createInitialState(now = Date.now()): TestState {
  return { version: 3, position: 0, preferences: [], asIs: false, vote: null, startedAt: now };
}

export const hasFeedback = (s: TestState): boolean => s.asIs || s.preferences.length > 0;
export const isFull = (s: TestState): boolean => s.preferences.length >= MAX_PREFERENCES;

/** What the second draft on the third screen follows. Someone who kept the draft as it was still sees what one instruction does. */
export const comparedPreferences = (s: TestState): Preference[] => (s.asIs ? ['status'] : s.preferences);
/** What the card says. Someone who kept the draft as it was, then preferred the example, gets the example's instruction as well as "keep that style". */
export const cardPreferences = (s: TestState): Preference[] => (s.asIs && s.vote === 'with' ? ['status'] : s.preferences);

/** `wanted` if its data exists, otherwise the furthest earlier screen that can be shown. */
export function reachable(state: TestState, wanted: number): number {
  const position = Math.max(0, Math.min(SCREENS.length - 1, wanted));
  return position > 1 && !hasFeedback(state) ? 1 : position;
}

export function reducer(state: TestState, action: Action): TestState {
  switch (action.type) {
    case 'TOGGLE': {
      const on = state.preferences.includes(action.preference);
      if (!on && isFull(state)) return state;
      const preferences = on ? state.preferences.filter((p) => p !== action.preference) : inOrder([...state.preferences, action.preference]);
      return { ...state, preferences, asIs: false, vote: null };
    }
    case 'TOGGLE_AS_IS':
      return { ...state, preferences: [], asIs: !state.asIs, vote: null };
    case 'VOTE':
      return hasFeedback(state) ? { ...state, vote: action.vote } : state;
    case 'GO_TO':
      return { ...state, position: reachable(state, action.position) };
    case 'RESTART':
      return createInitialState(action.now);
  }
}

// ---------------------------------------------------------------------------
// Refresh recovery. This tab only, taps only. A blocked or full sessionStorage must
// never stop the exercise.

export const STORAGE_KEY = 'untutorial-reply-test';
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

export function saveState(state: TestState, now = Date.now()): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: now, state }));
  } catch {
    // Recovery is a convenience.
  }
}

export function loadState(now = Date.now()): TestState | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const { savedAt, state: s } = JSON.parse(raw) as { savedAt: number; state: TestState };
    const valid =
      s?.version === 3 &&
      now - savedAt < MAX_AGE_MS &&
      Number.isInteger(s.position) &&
      Number.isFinite(s.startedAt) &&
      typeof s.asIs === 'boolean' &&
      Array.isArray(s.preferences) &&
      s.preferences.length <= (s.asIs ? 0 : MAX_PREFERENCES) &&
      s.preferences.every((p) => PREFERENCES.includes(p)) &&
      new Set(s.preferences).size === s.preferences.length &&
      (s.vote === null || VOTES.includes(s.vote));
    if (!valid) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return { ...s, preferences: inOrder(s.preferences), position: reachable(s, s.position) };
  } catch {
    return null;
  }
}
