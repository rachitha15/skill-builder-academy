import type { Draft, GoalId } from './core';
import { CHALLENGE, DEFAULT_CHECK_ID, GOAL_IDS, getCheck } from './core';

/** The challenge is the first four. The rest are optional and always lead back to the card. */
export const SCREENS = ['spot', 'brief', 'result', 'card', 'style', 'check', 'setup'] as const;
export type Screen = (typeof SCREENS)[number];
export type OptionalScreen = 'style' | 'check' | 'setup';
export const CARD = SCREENS.indexOf('card');

/** A line id, or how the learner passed on the question. */
export type Answer = string;
export const UNSURE = 'unsure';
export const SKIP = 'skip';

export interface TestState {
  version: 2;
  position: number;
  answer: Answer | null;
  goal: GoalId | null;
  /** Went straight to the card without finishing the challenge. */
  skippedToCard: boolean;
  check: { id: string; answer: Answer | null };
  startedAt: number;
}

export type Action =
  | { type: 'ANSWER'; answer: Answer }
  | { type: 'SET_GOAL'; goal: GoalId }
  | { type: 'SKIP_TO_CARD' }
  | { type: 'GO_TO'; position: number }
  | { type: 'ANSWER_CHECK'; answer: Answer }
  | { type: 'PICK_CHECK'; id: string }
  | { type: 'RESTART'; now: number };

export const screenAt = (position: number): Screen => SCREENS[position] ?? 'spot';
export const positionOf = (screen: Screen): number => SCREENS.indexOf(screen);

export function createInitialState(now = Date.now()): TestState {
  return { version: 2, position: 0, answer: null, goal: null, skippedToCard: false, check: { id: DEFAULT_CHECK_ID, answer: null }, startedAt: now };
}

function canShow(state: TestState, position: number): boolean {
  if (position === 0) return true;
  if (position === 1) return state.answer !== null;
  if (position === 2) return state.answer !== null && state.goal !== null;
  return position < SCREENS.length && (state.skippedToCard || (state.answer !== null && state.goal !== null));
}

/** `wanted` if its data exists, otherwise the furthest earlier screen that can be shown. */
export function reachable(state: TestState, wanted: number): number {
  let position = Math.max(0, Math.min(SCREENS.length - 1, wanted));
  while (!canShow(state, position)) position--;
  return position;
}

/** Where Back leads when the browser's own history can't say. */
export function parentOf(state: TestState, position: number): number {
  if (position > CARD) return CARD;
  return reachable(state, position - 1);
}

export function reducer(state: TestState, action: Action): TestState {
  switch (action.type) {
    case 'ANSWER':
      return state.answer === null && isAnswer(action.answer, CHALLENGE.draft) ? { ...state, answer: action.answer } : state;
    case 'SET_GOAL':
      return state.answer === null ? state : { ...state, goal: action.goal };
    case 'SKIP_TO_CARD':
      return { ...state, skippedToCard: true, position: CARD };
    case 'GO_TO':
    {
      const position = reachable(state, action.position);
      // Seeing the result means the test was finished after all.
      return { ...state, position, skippedToCard: state.skippedToCard && position !== 2 };
    }
    case 'ANSWER_CHECK': {
      const check = getCheck(state.check.id);
      if (!check || state.check.answer !== null || !isAnswer(action.answer, check.draft)) return state;
      return { ...state, check: { ...state.check, answer: action.answer } };
    }
    case 'PICK_CHECK':
      return getCheck(action.id) ? { ...state, check: { id: action.id, answer: null } } : state;
    case 'RESTART':
      return createInitialState(action.now);
  }
}

const isAnswer = (answer: unknown, draft: Draft): boolean =>
  answer === UNSURE || answer === SKIP || draft.lines.some((l) => l.id === answer);

export type Verdict = 'caught' | 'slop' | 'fine' | 'unsure' | 'skipped';
/** What the learner did, so nobody is told they caught something they didn't. */
export function verdictFor(answer: Answer, draft: Draft): Verdict {
  if (answer === UNSURE) return 'unsure';
  const line = draft.lines.find((l) => l.id === answer);
  if (!line) return 'skipped';
  return line.kind === 'risk' ? 'caught' : line.kind;
}

// ---------------------------------------------------------------------------
// Refresh recovery. This tab only, taps only: nothing typed is ever saved. A blocked
// or full sessionStorage must never stop the test.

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
    const check = getCheck(s?.check?.id);
    const valid =
      s?.version === 2 &&
      now - savedAt < MAX_AGE_MS &&
      Number.isInteger(s.position) &&
      typeof s.skippedToCard === 'boolean' &&
      Number.isFinite(s.startedAt) &&
      (s.answer === null || isAnswer(s.answer, CHALLENGE.draft)) &&
      (s.goal === null || GOAL_IDS.includes(s.goal)) &&
      !!check &&
      (s.check.answer === null || isAnswer(s.check.answer, check.draft));
    if (!valid) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return { ...s, position: reachable(s, s.position) };
  } catch {
    return null;
  }
}
