import type { DecisionId, ErrorCode, Mode, ReplyContent, RoleId, RoundContent, RoundNumber, ToneId } from './core';
import { ROLE_IDS, TONE_IDS, getFixture, validateReply, validateRound } from './core';

export type Screen = 'landing' | 'scenario' | 'decision' | 'reveal' | 'playbook';

export interface ReplyResult {
  mode: Mode;
  content: ReplyContent;
  decisionId: DecisionId;
  toneId: ToneId;
  preferProse: boolean;
}
export interface RoundResult {
  mode: Mode;
  round: RoundContent;
  /** Null when the round was built in the browser. Such a round never goes to the live API. */
  roundToken: string | null;
}
export interface RoundSlot extends RoundResult {
  decisionId: DecisionId | null;
  /** Kept per round, so each round's choices always match its own reply. */
  toneId: ToneId;
  preferProse: boolean;
  reply: ReplyResult | null;
}
export interface ExerciseState {
  version: 1;
  exerciseId: string;
  roleId: RoleId;
  /** Last voice chosen: the starting point for the next round. */
  toneId: ToneId;
  preferProse: boolean;
  startedAt: number | null;
  /** 0 is the landing page, 1-4 the first round, 5-8 the transfer round. */
  position: number;
  rounds: { 1: RoundSlot | null; 2: RoundSlot | null };
  pending: { op: 'round' | 'reply'; requestId: string; roundNumber: RoundNumber } | null;
  error: { op: 'round' | 'reply'; code: ErrorCode; message: string; roundNumber: RoundNumber; failures: number } | null;
}

export type Action =
  | { type: 'SET_ROLE'; roleId: RoleId }
  | { type: 'SET_TONE'; toneId: ToneId }
  | { type: 'SET_PROSE'; preferProse: boolean }
  | { type: 'SET_DECISION'; decisionId: DecisionId }
  | { type: 'BEGIN'; exerciseId: string; now: number }
  | { type: 'REQUEST'; op: 'round' | 'reply'; requestId: string; roundNumber: RoundNumber }
  | { type: 'ROUND_READY'; requestId: string; result: RoundResult }
  | { type: 'REPLY_READY'; requestId: string; result: ReplyResult }
  | { type: 'REQUEST_FAILED'; requestId: string; code: ErrorCode; message: string }
  | { type: 'GO_TO'; position: number }
  | { type: 'RESTART'; exerciseId: string };

const SCREENS: Screen[] = ['scenario', 'decision', 'reveal', 'playbook'];
export const LAST_POSITION = 8;

export const screenAt = (position: number): Screen => (position === 0 ? 'landing' : SCREENS[(position - 1) % 4]);
export const roundAt = (position: number): RoundNumber => (position > 4 ? 2 : 1);
export const positionOf = (round: RoundNumber, screen: Exclude<Screen, 'landing'>): number =>
  (round - 1) * 4 + SCREENS.indexOf(screen) + 1;

export function createInitialState(exerciseId: string): ExerciseState {
  return {
    version: 1, exerciseId, roleId: 'general', toneId: 'direct_professional', preferProse: true, startedAt: null,
    position: 0, rounds: { 1: null, 2: null }, pending: null, error: null,
  };
}

/** The furthest position up to `wanted` that can be reached without skipping a missing step. */
export function reachable(state: ExerciseState, wanted: number): number {
  let position = 0;
  while (position < Math.min(LAST_POSITION, wanted)) {
    const next = position + 1;
    const slot = state.rounds[roundAt(next)];
    const needsReply = screenAt(next) === 'reveal' || screenAt(next) === 'playbook';
    if (!slot || (needsReply && !slot.reply) || (next === 5 && !state.rounds[1]?.reply)) break;
    position = next;
  }
  return position;
}

export function replyIsCurrent(state: ExerciseState): boolean {
  const slot = state.rounds[roundAt(state.position)];
  return !!slot?.reply && slot.reply.decisionId === slot.decisionId && slot.reply.toneId === slot.toneId && slot.reply.preferProse === slot.preferProse;
}

const activeSlot = (state: ExerciseState): RoundSlot | null => state.rounds[roundAt(state.position)];

/** Updates the round on screen, dropping a reply that no longer matches the choices. */
function withActiveSlot(state: ExerciseState, patch: Partial<RoundSlot>): ExerciseState {
  const n = roundAt(state.position);
  const slot = state.rounds[n];
  if (!slot) return state;
  return { ...state, rounds: { ...state.rounds, [n]: { ...slot, ...patch } } };
}

export function reducer(state: ExerciseState, action: Action): ExerciseState {
  switch (action.type) {
    case 'SET_ROLE':
      return state.pending ? state : { ...state, roleId: action.roleId, error: null };
    case 'SET_TONE':
      if (state.pending || action.toneId === activeSlot(state)?.toneId) return state;
      return withActiveSlot({ ...state, toneId: action.toneId, error: null }, { toneId: action.toneId, reply: null });
    case 'SET_PROSE':
      if (state.pending || action.preferProse === activeSlot(state)?.preferProse) return state;
      return withActiveSlot({ ...state, preferProse: action.preferProse, error: null }, { preferProse: action.preferProse, reply: null });
    case 'SET_DECISION': {
      const slot = state.rounds[roundAt(state.position)];
      if (state.pending || !slot || slot.decisionId === action.decisionId) return state;
      return withActiveSlot({ ...state, error: null }, { decisionId: action.decisionId, reply: null });
    }
    case 'BEGIN':
      return { ...createInitialState(action.exerciseId), roleId: state.roleId, toneId: state.toneId, preferProse: state.preferProse, startedAt: action.now, error: state.error };
    case 'REQUEST':
      if (state.pending) return state;
      return { ...state, pending: { op: action.op, requestId: action.requestId, roundNumber: action.roundNumber } };
    case 'ROUND_READY': {
      if (state.pending?.op !== 'round' || state.pending.requestId !== action.requestId) return state;
      const n = state.pending.roundNumber;
      return {
        ...state,
        pending: null,
        error: null,
        position: positionOf(n, 'scenario'),
        rounds: { ...state.rounds, [n]: { ...action.result, decisionId: null, toneId: state.toneId, preferProse: state.preferProse, reply: null } },
      };
    }
    case 'REPLY_READY': {
      if (state.pending?.op !== 'reply' || state.pending.requestId !== action.requestId) return state;
      const n = state.pending.roundNumber;
      const slot = state.rounds[n];
      if (!slot) return { ...state, pending: null };
      return {
        ...state,
        pending: null,
        error: null,
        position: positionOf(n, 'reveal'),
        rounds: { ...state.rounds, [n]: { ...slot, reply: action.result } },
      };
    }
    case 'REQUEST_FAILED': {
      if (!state.pending || state.pending.requestId !== action.requestId) return state;
      const { op, roundNumber } = state.pending;
      const failures = state.error?.op === op && state.error.roundNumber === roundNumber ? state.error.failures + 1 : 1;
      return { ...state, pending: null, error: { op, roundNumber, code: action.code, message: action.message, failures } };
    }
    case 'GO_TO': {
      const position = reachable(state, action.position);
      // A role picked on the landing page only counts once a new round starts.
      const roleId = position > 0 ? state.rounds[1]?.round.scenario.roleId ?? state.roleId : state.roleId;
      // Moving away abandons a request in flight: its late answer no longer matches `pending`.
      return { ...state, roleId, position, pending: null, error: null };
    }
    case 'RESTART':
      return createInitialState(action.exerciseId);
  }
}

// ---------------------------------------------------------------------------
// Refresh recovery. Tab-scoped, synthetic content only, and optional: a blocked or
// full sessionStorage must never stop the exercise.

export const STORAGE_KEY = 'untutorial-reply-test';
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

export function saveState(state: ExerciseState, now = Date.now()): void {
  try {
    if (state.startedAt === null) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: now, state: { ...state, pending: null, error: null } }));
  } catch {
    // Recovery is a convenience.
  }
}

export function loadState(now = Date.now()): ExerciseState | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const { savedAt, state } = JSON.parse(raw) as { savedAt: number; state: ExerciseState };
    const valid =
      state?.version === 1 &&
      typeof state.exerciseId === 'string' &&
      ROLE_IDS.includes(state.roleId) &&
      TONE_IDS.includes(state.toneId) &&
      typeof state.preferProse === 'boolean' &&
      Number.isInteger(state.position) &&
      now - savedAt < MAX_AGE_MS &&
      ([1, 2] as const).every((n) => slotIsValid(state.rounds[n], n));
    if (!valid) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    const restored = { ...state, pending: null, error: null };
    return { ...restored, position: reachable(restored, state.position) };
  } catch {
    return null;
  }
}

function slotIsValid(slot: RoundSlot | null, n: RoundNumber): boolean {
  if (slot === null) return true;
  const fixture = getFixture(slot.round.scenario.roleId, n);
  if (!TONE_IDS.includes(slot.toneId) || typeof slot.preferProse !== 'boolean' || !validateRound(slot.round, fixture).ok) return false;
  if (slot.reply === null) return true;
  if (!TONE_IDS.includes(slot.reply.toneId) || typeof slot.reply.preferProse !== 'boolean') return false;
  return validateReply(slot.reply.content, slot.round, fixture, slot.reply.decisionId).ok;
}
