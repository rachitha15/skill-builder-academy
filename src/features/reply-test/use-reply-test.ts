import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import type { Analytics } from './analytics';
import { choiceLabel, durationBucket, sourceFrom } from './analytics';
import type { Preference } from './core';
import type { Vote } from './state-machine';
import { CARD, createInitialState, hasFeedback, isFull, loadState, reachable, reducer, saveState, screenAt } from './state-machine';

interface HistoryState {
  /** Position this entry shows. */
  replyTest?: number;
  /** How many of our own entries come before this one, and the position the last of them shows. */
  depth?: number;
  previous?: number;
}

export function useReplyTest(analytics: Analytics) {
  const navigationType = useNavigationType();
  const location = useLocation();
  const [state, dispatch] = useReducer(reducer, undefined, () => {
    const saved = loadState();
    // Refresh, Back and Forward keep the history entry we wrote. Without one, someone who
    // finished has followed a link here, and wants to start again, not to see their old card.
    const newVisit = (location.state as HistoryState | null)?.replyTest === undefined;
    return saved && !(newVisit && saved.position === CARD) ? saved : createInitialState();
  });
  const latest = useRef(state);
  latest.current = state;

  const navigate = useNavigate();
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
    writeEntry(position, forward && position > current);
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

  const back = useCallback(() => {
    const s = latest.current;
    const { previous } = history;
    const entryIsOurs = history.replyTest === s.position && !!history.depth && previous !== undefined;
    if (entryIsOurs && previous !== s.position && reachable(s, previous) === previous) navigate(-1);
    else goTo(s.position - 1);
  }, [goTo, history, navigate]);

  const restart = useCallback(() => {
    dispatch({ type: 'RESTART', now: Date.now() });
    // Rewind to our first entry, so Back leaves the page instead of replaying old steps.
    if (history.depth) {
      rewinding.current = true;
      navigate(-history.depth);
    }
  }, [history.depth, navigate]);

  const toggle = useCallback(
    (preference: Preference) => {
      const s = latest.current;
      if (!s.preferences.includes(preference) && !isFull(s)) analytics.track('feedback_selected', { feedback: preference });
      dispatch({ type: 'TOGGLE', preference });
    },
    [analytics],
  );
  const toggleAsIs = useCallback(() => {
    if (!latest.current.asIs) analytics.track('feedback_selected', { feedback: 'as_is' });
    dispatch({ type: 'TOGGLE_AS_IS' });
  }, [analytics]);
  const vote = useCallback(
    (choice: Vote) => {
      if (choice !== latest.current.vote) analytics.track('preference_vote', { vote: choice, choices: choiceLabel(latest.current) });
      dispatch({ type: 'VOTE', vote: choice });
    },
    [analytics],
  );

  // -- View events (no-op unless analytics is switched on) --------------------------
  // Each counts once per run, however often someone goes back and forth.
  const seen = useRef(new Set<string>());
  const rewritten = hasFeedback(state) && !state.asIs;
  useEffect(() => {
    const s = latest.current;
    const once = (name: string, track: () => void) => {
      const key = `${s.startedAt}:${name}`;
      if (seen.current.has(key)) return;
      seen.current.add(key);
      track();
    };
    const timing = { durationBucket: durationBucket(Date.now() - s.startedAt) };
    if (screen === 'meet') once('start', () => analytics.track('start', { source: sourceFrom(window.location.search) }));
    if (screen === 'feedback' && rewritten) once('rewrite', () => analytics.track('first_rewrite_seen', timing));
    if (screen === 'payoff') once('transfer', () => analytics.track('transfer_seen', { choices: choiceLabel(s), ...timing }));
  }, [analytics, screen, rewritten]);

  return useMemo(
    () => ({ state, screen, toggle, toggleAsIs, vote, next, back, restart }),
    [back, next, restart, screen, state, toggle, toggleAsIs, vote],
  );
}
