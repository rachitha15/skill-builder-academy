import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import type { Analytics, AnswerKind } from './analytics';
import { durationBucket, sourceFrom } from './analytics';
import type { GoalId } from './core';
import { CHALLENGE, getCheck } from './core';
import type { Answer, OptionalScreen, Verdict } from './state-machine';
import { CARD, createInitialState, loadState, parentOf, positionOf, reachable, reducer, saveState, screenAt, verdictFor } from './state-machine';

interface HistoryState {
  /** Position this entry shows. */
  replyTest?: number;
  /** How many of our own entries come before this one, and the position the last of them shows. */
  depth?: number;
  previous?: number;
}
const answerKind = (v: Verdict): AnswerKind => (v === 'slop' || v === 'fine' ? 'missed' : v);

export function useReplyTest(analytics: Analytics) {
  const [state, dispatch] = useReducer(reducer, undefined, () => loadState() ?? createInitialState());
  const latest = useRef(state);
  latest.current = state;

  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const history = useMemo(() => (location.state ?? {}) as HistoryState, [location.state]);
  const { position } = state;
  const screen = screenAt(position);

  useEffect(() => saveState(state), [state]);

  // Every screen starts at its top. Left alone, the browser would restore an old scroll
  // position after Start over, Back or Forward, hiding the heading and the message.
  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    // The browser remembers this per history entry, even across a refresh, so the old value
    // may be our own. The rest of the site uses the default.
    return () => { window.history.scrollRestoration = 'auto'; };
  }, []);

  // The phone's Back button should step through the test, so every forward step adds a
  // history entry. The reducer stays in charge: it only accepts positions whose data exists.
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
    writeEntry(position, forward && (position > current || position > CARD));
  };
  // A restored test corrects its entry after mounting, once the router is listening.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => syncEntry(false), []);
  // Later steps write theirs before the browser paints. Any later, and a quick Back press
  // could arrive while the new step is on screen but not yet in the history.
  const mounted = useRef(false);
  useLayoutEffect(() => {
    if (mounted.current) syncEntry(true);
    mounted.current = true;
    // Runs when the test moves, not when the URL does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position]);

  const goTo = useCallback((next: number) => dispatch({ type: 'GO_TO', position: next }), []);
  const next = useCallback(() => goTo(latest.current.position + 1), [goTo]);
  const open = useCallback((optional: OptionalScreen) => goTo(positionOf(optional)), [goTo]);

  const back = useCallback(() => {
    const s = latest.current;
    const { previous } = history;
    const entryIsOurs = history.replyTest === s.position && !!history.depth && previous !== undefined;
    if (entryIsOurs && previous !== s.position && reachable(s, previous) === previous) navigate(-1);
    else goTo(parentOf(s, s.position));
  }, [goTo, history, navigate]);

  const restart = useCallback(() => {
    analytics.track('restart');
    dispatch({ type: 'RESTART', now: Date.now() });
    // Rewind to our first entry, so Back leaves the page instead of replaying old steps.
    if (history.depth) {
      rewinding.current = true;
      navigate(-history.depth);
    }
  }, [analytics, history.depth, navigate]);

  const answer = useCallback(
    (value: Answer) => {
      dispatch({ type: 'ANSWER', answer: value });
      analytics.track('line_answered', { answer: answerKind(verdictFor(value, CHALLENGE.draft)) });
    },
    [analytics],
  );
  const chooseGoal = useCallback((goal: GoalId) => dispatch({ type: 'SET_GOAL', goal }), []);
  const skipToCard = useCallback(() => dispatch({ type: 'SKIP_TO_CARD' }), []);
  const answerCheck = useCallback(
    (value: Answer) => {
      const check = getCheck(latest.current.check.id);
      dispatch({ type: 'ANSWER_CHECK', answer: value });
      if (check) analytics.track('check_answered', { roleId: check.roleId, answer: answerKind(verdictFor(value, check.draft)) });
    },
    [analytics],
  );
  const pickCheck = useCallback((id: string) => dispatch({ type: 'PICK_CHECK', id }), []);

  // -- View events (no-op unless analytics is switched on) --------------------------
  // Each screen counts once per run, however often someone goes back and forth.
  const viewed = useRef(new Set<string>());
  useEffect(() => {
    const s = latest.current;
    const view = `${s.startedAt}:${screen}`;
    if (viewed.current.has(view)) return;
    viewed.current.add(view);
    if (screen === 'spot') analytics.track('test_viewed', { source: sourceFrom(window.location.search) });
    if (screen === 'result') analytics.track('result_viewed', { goalId: s.goal ?? undefined, durationBucket: durationBucket(Date.now() - s.startedAt) });
    if (screen === 'card') analytics.track('card_viewed', { goalId: s.goal ?? undefined });
    if (screen === 'style') analytics.track('style_opened');
    if (screen === 'check') analytics.track('check_opened');
    if (screen === 'setup') analytics.track('setup_opened');
  }, [analytics, screen]);

  return useMemo(
    () => ({ state, screen, answer, chooseGoal, skipToCard, answerCheck, pickCheck, next, open, back, restart }),
    [answer, answerCheck, back, chooseGoal, next, open, pickCheck, restart, screen, skipToCard, state],
  );
}
