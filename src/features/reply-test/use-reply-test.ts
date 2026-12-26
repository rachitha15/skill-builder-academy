import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import type { Analytics, EventInput } from './analytics';
import { durationBucket, sourceFrom } from './analytics';
import type { RoundNumber } from './core';
import type { ReplyTestService } from './service';
import { ServiceError, curatedReply, curatedRound } from './service';
import { createInitialState, loadState, positionOf, reachable, reducer, replyIsCurrent, roundAt, saveState, screenAt } from './state-machine';

const newId = (): string => {
  // randomUUID needs a secure context; a phone opening a LAN preview doesn't have one.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

interface HistoryState {
  /** Position this entry shows. */
  replyTest?: number;
  /** How many of our own entries come before this one, and the position the last of them shows. */
  depth?: number;
  previous?: number;
}

export function useReplyTest(service: ReplyTestService, analytics: Analytics) {
  const [state, dispatch] = useReducer(reducer, undefined, () => loadState() ?? createInitialState(newId()));
  const latest = useRef(state);
  latest.current = state;
  const inFlight = useRef<AbortController | null>(null);

  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const history = (location.state ?? {}) as HistoryState;
  const { position } = state;
  const roundNumber = roundAt(position);
  const screen = screenAt(position);
  const slot = position === 0 ? null : state.rounds[roundNumber];

  const track = useCallback(
    (event: Parameters<Analytics['track']>[0], extra: Partial<EventInput> = {}) =>
      analytics.track(event, { exerciseId: latest.current.exerciseId, roleId: latest.current.roleId, ...extra }),
    [analytics],
  );

  useEffect(() => saveState(state), [state]);
  useEffect(() => () => inFlight.current?.abort(), []);

  // The phone's Back button should step through the exercise, so every forward step
  // adds a history entry. The reducer stays in charge: it only accepts positions
  // whose data exists.
  const entryKey = useRef(location.key);
  /** True between Start over and the browser arriving back at the first entry. */
  const rewinding = useRef(false);
  const writeEntry = (next: number, forward: boolean) =>
    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: !forward,
      state: (forward
        ? { replyTest: next, depth: (history.depth ?? 0) + 1, previous: history.replyTest ?? 0 }
        : { ...history, replyTest: next }) satisfies HistoryState,
    });
  useEffect(() => {
    if (location.key === entryKey.current) return;
    entryKey.current = location.key;
    if (navigationType !== 'POP') return;
    rewinding.current = false;
    inFlight.current?.abort();
    const wanted = history.replyTest ?? 0;
    const target = reachable(latest.current, wanted);
    dispatch({ type: 'GO_TO', position: target });
    // Forward can land on a step that no longer exists while the screen stays the same,
    // so the effect below won't correct it. Return to the entry the learner came from.
    if (target === latest.current.position && target !== wanted) {
      if (history.depth && history.previous === target) navigate(-1);
      else writeEntry(target, false);
    }
    // Runs when the URL entry changes. Everything else it reads is current by then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  const syncEntry = (forward: boolean) => {
    const current = history.replyTest ?? 0;
    if (current === position || rewinding.current) return;
    writeEntry(position, forward && position > current);
  };
  // A restored exercise corrects its entry after mounting, once the router is listening.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => syncEntry(false), []);
  // Later steps write theirs before the browser paints. Any later, and a quick Back press
  // could arrive while the new step is on screen but not yet in the history.
  const mounted = useRef(false);
  useLayoutEffect(() => {
    if (mounted.current) syncEntry(true);
    mounted.current = true;
    // Runs when the exercise moves, not when the URL does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position]);

  const goTo = useCallback((next: number) => {
    inFlight.current?.abort();
    dispatch({ type: 'GO_TO', position: next });
  }, []);

  const back = useCallback(() => {
    if (history.replyTest === position && history.depth && history.previous === position - 1) navigate(-1);
    else goTo(position - 1);
  }, [goTo, history.depth, history.previous, history.replyTest, navigate, position]);

  // -- Requests -----------------------------------------------------------------

  const requestRound = useCallback(
    async (n: RoundNumber, useCurated: boolean) => {
      const s = latest.current;
      if (s.pending) return;
      const requestId = newId();
      const controller = new AbortController();
      inFlight.current = controller;
      dispatch({ type: 'REQUEST', op: 'round', requestId, roundNumber: n });
      try {
        const input = { exerciseId: s.exerciseId, roleId: s.roleId, roundNumber: n, previousRoundToken: s.rounds[1]?.roundToken ?? null, requestId };
        const result = useCurated ? curatedRound(input) : await service.getRound(input, controller.signal);
        dispatch({ type: 'ROUND_READY', requestId, result });
        if (useCurated) track('fallback_shown', { roundNumber: n, mode: 'curated' });
      } catch (error) {
        if (controller.signal.aborted) return;
        const { code, message } = asServiceError(error);
        dispatch({ type: 'REQUEST_FAILED', requestId, code, message });
        track('error_shown', { roundNumber: n, errorCode: code });
      }
    },
    [service, track],
  );

  const requestReply = useCallback(
    async (useCurated: boolean) => {
      const s = latest.current;
      const n = roundAt(s.position);
      const active = s.rounds[n];
      if (s.pending || !active?.decisionId) return;
      const requestId = newId();
      const controller = new AbortController();
      inFlight.current = controller;
      dispatch({ type: 'REQUEST', op: 'reply', requestId, roundNumber: n });
      track('decision_submitted', { roundNumber: n, decisionId: active.decisionId, mode: active.mode });
      try {
        const input = { exerciseId: s.exerciseId, round: active, decisionId: active.decisionId, toneId: active.toneId, preferProse: active.preferProse, requestId };
        const result = useCurated ? curatedReply(input) : await service.getReply(input, controller.signal);
        dispatch({ type: 'REPLY_READY', requestId, result });
        if (useCurated) track('fallback_shown', { roundNumber: n, mode: 'curated' });
      } catch (error) {
        if (controller.signal.aborted) return;
        const { code, message } = asServiceError(error);
        dispatch({ type: 'REQUEST_FAILED', requestId, code, message });
        track('error_shown', { roundNumber: n, errorCode: code });
      }
    },
    [service, track],
  );

  const start = useCallback(
    (useCurated = false) => {
      const s = latest.current;
      if (s.pending) return;
      // Same role, round already here: carry on instead of generating it again.
      if (s.rounds[1]?.round.scenario.roleId === s.roleId) return goTo(1);
      const exerciseId = newId();
      dispatch({ type: 'BEGIN', exerciseId, now: Date.now() });
      latest.current = { ...latest.current, exerciseId, rounds: { 1: null, 2: null } };
      track('test_started', { source: sourceFrom(window.location.search) });
      void requestRound(1, useCurated);
    },
    [goTo, requestRound, track],
  );

  const startTransfer = useCallback(
    (useCurated = false) => {
      const s = latest.current;
      if (s.pending) return;
      if (s.rounds[2]) return goTo(positionOf(2, 'scenario'));
      track('transfer_started', { roundNumber: 2 });
      void requestRound(2, useCurated);
    },
    [goTo, requestRound, track],
  );

  const submitDecision = useCallback(
    (useCurated = false) => {
      const s = latest.current;
      if (s.pending) return;
      if (replyIsCurrent(s)) return goTo(positionOf(roundAt(s.position), 'reveal'));
      void requestReply(useCurated);
    },
    [goTo, requestReply],
  );

  const restart = useCallback(() => {
    inFlight.current?.abort();
    track('restart');
    dispatch({ type: 'RESTART', exerciseId: newId() });
    // Rewind to our first entry, so Back leaves the page instead of replaying old steps.
    if (history.depth) {
      rewinding.current = true;
      navigate(-history.depth);
    }
  }, [history.depth, navigate, track]);

  /** After a failure: try the same thing once more, or switch to labelled curated content. */
  const recover = useCallback(
    (how: 'retry' | 'curated') => {
      const { error } = latest.current;
      if (!error) return;
      const curated = how === 'curated';
      if (error.op === 'reply') submitDecision(curated);
      else if (error.roundNumber === 1) void requestRound(1, curated);
      else startTransfer(curated);
    },
    [requestRound, startTransfer, submitDecision],
  );

  // -- View events (no-op unless analytics is switched on) --------------------------

  useEffect(() => {
    if (screen === 'landing') track('landing_viewed', { source: sourceFrom(window.location.search) });
    if (screen === 'scenario') track('scenario_viewed', { roundNumber, mode: slot?.mode });
    if (screen === 'reveal') {
      const elapsed = latest.current.startedAt ? durationBucket(Date.now() - latest.current.startedAt) : undefined;
      track('result_viewed', { roundNumber, mode: slot?.reply?.mode, durationBucket: elapsed });
      if (roundNumber === 2) track('transfer_completed', { roundNumber });
    }
    if (screen === 'playbook') track('playbook_viewed', { roundNumber });
    // Once per screen; the sink also removes repeats within a round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position, track]);

  return useMemo(
    () => ({ state, dispatch, screen, roundNumber, slot, start, startTransfer, submitDecision, restart, recover, back, goTo, track }),
    [back, goTo, recover, restart, roundNumber, screen, slot, start, startTransfer, state, submitDecision, track],
  );
}

function asServiceError(error: unknown): ServiceError {
  return error instanceof ServiceError ? error : new ServiceError('INTERNAL_ERROR', 'Something went wrong on our side. Your choices are saved.');
}

export type ReplyTestController = ReturnType<typeof useReplyTest>;
