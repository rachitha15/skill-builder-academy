import type { Ask, Check, OtherAsk, OtherId, Reason } from './sources';
import { ASKS, CHECKS, OTHER_ASKS, OTHER_IDS, REASONS, otherAnswer } from './sources';
import type { Field, Fields, Task } from './workflow';
import { FIELDS, FIELD_MAX, PRESETS, TASKS } from './workflow';

export const SCREENS = ['setup', 'ask', 'briefing', 'message', 'updated', 'elsewhere', 'workflow'] as const;
export type Screen = (typeof SCREENS)[number];
/** Seven screens, five steps: asking and its answer are one step, and so are the message and its effect. */
export const STEP_NAMES = ['The setup', 'Get Pip working', 'The surprise', 'Try it elsewhere', 'Take it to work'];
export const STEP_OF: Record<Screen, number> = { setup: 0, ask: 1, briefing: 1, message: 2, updated: 2, elsewhere: 3, workflow: 4 };
export const LAST = SCREENS.length - 1;

export const GIVEN = ['review', 'tracker'] as const;
export type Given = (typeof GIVEN)[number];

export interface State {
  version: 1;
  position: number;
  startedAt: number;
  given: Given[];
  ask: Ask | null;
  /** The thinner request Pip has just answered, if that was it. */
  answered: Exclude<Ask, 'full'> | null;
  briefed: boolean;
  messageAdded: boolean;
  updated: boolean;
  reason: Reason | null;
  other: { given: OtherId[]; ask: OtherAsk | null; ran: boolean; tried: boolean; check: Check | null };
  task: Task | null;
  /** Only tasks the learner has changed. */
  edits: Partial<Record<Task, Fields>>;
}

export type Action =
  | { type: 'GIVE'; source: Given }
  | { type: 'ASK'; ask: Ask }
  | { type: 'ANSWERED' }
  | { type: 'ADD_MESSAGE' }
  | { type: 'RERAN' }
  | { type: 'REASON'; reason: Reason }
  | { type: 'OTHER_GIVE'; source: OtherId }
  | { type: 'OTHER_ASK'; ask: OtherAsk }
  | { type: 'OTHER_RAN' }
  | { type: 'OTHER_CHECK'; check: Check }
  | { type: 'TASK'; task: Task }
  | { type: 'EDIT'; field: Field; value: string }
  | { type: 'GO_TO'; position: number }
  | { type: 'RESTART'; now: number };

export const createState = (now = Date.now()): State => ({
  version: 1, position: 0, startedAt: now, given: [], ask: null, answered: null, briefed: false, messageAdded: false, updated: false, reason: null,
  other: { given: [], ask: null, ran: false, tried: false, check: null }, task: null, edits: {},
});

export const screenAt = (position: number): Screen => SCREENS[position] ?? 'setup';
export const fieldsOf = (s: State, task: Task): Fields => s.edits[task] ?? PRESETS[task].fields;
export const canAsk = (s: State): boolean => s.given.length === GIVEN.length && s.ask !== null;
export const otherResult = ({ other }: State) => (other.ran && other.ask ? otherAnswer(other.given, other.ask) : null);

/** `wanted`, or the furthest earlier screen whose data exists. */
export function reachable(s: State, wanted: number): number {
  const furthest = !s.briefed ? 1 : !s.updated ? 3 : !s.reason ? 4 : !s.other.tried ? 5 : LAST;
  return Math.max(0, Math.min(furthest, wanted));
}

const toggle = <T extends string>(order: readonly T[], list: T[], item: T): T[] => {
  const next = list.includes(item) ? list.filter((i) => i !== item) : [...list, item];
  return order.filter((i) => next.includes(i));
};
/** A different request means a different briefing, so what came after it goes. */
const unbriefed = { answered: null, briefed: false, messageAdded: false, updated: false, reason: null };

export function reducer(s: State, action: Action): State {
  switch (action.type) {
    case 'GIVE': return { ...s, ...unbriefed, given: toggle(GIVEN, s.given, action.source) };
    case 'ASK': return action.ask === s.ask ? s : { ...s, ...unbriefed, ask: action.ask };
    case 'ANSWERED':
      if (!canAsk(s)) return s;
      return s.ask === 'full' ? { ...s, answered: null, briefed: true, position: 2 } : { ...s, answered: s.ask as State['answered'] };
    case 'ADD_MESSAGE': return s.briefed ? { ...s, messageAdded: true } : s;
    case 'RERAN': return s.messageAdded ? { ...s, updated: true, position: 4 } : s;
    case 'REASON': return s.updated ? { ...s, reason: action.reason } : s;
    case 'OTHER_GIVE': return { ...s, other: { ...s.other, given: toggle(OTHER_IDS, s.other.given, action.source), ran: false, check: null } };
    case 'OTHER_ASK': return action.ask === s.other.ask ? s : { ...s, other: { ...s.other, ask: action.ask, ran: false, check: null } };
    case 'OTHER_RAN': return s.other.given.length && s.other.ask ? { ...s, other: { ...s.other, ran: true, tried: true } } : s;
    case 'OTHER_CHECK': return otherResult(s)?.outcome === 'solved' ? { ...s, other: { ...s.other, check: action.check } } : s;
    case 'TASK': return { ...s, task: action.task };
    case 'EDIT': return s.task ? { ...s, edits: { ...s.edits, [s.task]: { ...fieldsOf(s, s.task), [action.field]: action.value.slice(0, FIELD_MAX) } } } : s;
    case 'GO_TO': return { ...s, position: reachable(s, action.position) };
    case 'RESTART': return createState(action.now);
  }
}

// ---------------------------------------------------------------------------
// Refresh recovery, in this tab only. Blocked or full storage must never stop the exercise.

export const STORAGE_KEY = 'untutorial-briefing-test';
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

export function saveState(state: State, now = Date.now()): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: now, state }));
  } catch {
    // Recovery is a convenience.
  }
}

const oneOf = (options: readonly string[], value: unknown) => value === null || options.includes(value as string);
const someOf = (options: readonly string[], value: unknown) => Array.isArray(value) && new Set(value).size === value.length && value.every((v) => options.includes(v));
const isFields = (value: unknown) => !!value && FIELDS.every((f) => typeof (value as Fields)[f] === 'string' && (value as Fields)[f].length <= FIELD_MAX);

export function loadState(now = Date.now()): State | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const { savedAt, state: s } = JSON.parse(raw) as { savedAt: number; state: State };
    const valid =
      s?.version === 1 && now - savedAt < MAX_AGE_MS && Number.isInteger(s.position) && Number.isFinite(s.startedAt) &&
      [s.briefed, s.messageAdded, s.updated, s.other.ran, s.other.tried].every((b) => typeof b === 'boolean') &&
      someOf(GIVEN, s.given) && oneOf(ASKS, s.ask) && oneOf(['summary', 'yes-no'], s.answered) && oneOf(REASONS, s.reason) &&
      someOf(OTHER_IDS, s.other.given) && oneOf(OTHER_ASKS, s.other.ask) && oneOf(CHECKS, s.other.check) &&
      oneOf(TASKS, s.task) && Object.entries(s.edits).every(([task, fields]) => TASKS.includes(task as Task) && isFields(fields));
    if (!valid) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return { ...s, position: reachable(s, s.position) };
  } catch {
    return null;
  }
}
