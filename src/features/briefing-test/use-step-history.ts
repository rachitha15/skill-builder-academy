import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

interface Entry {
  /** Position this entry shows. */
  briefingStep?: number;
  /** How many of our own entries come before this one, and the position the last of them shows. */
  depth?: number;
  previous?: number;
}
/** Refresh, Back and Forward keep the entry we wrote. Someone following a link here has none. */
export const isNewVisit = (locationState: unknown): boolean => (locationState as Entry | null)?.briefingStep === undefined;

/**
 * Makes the phone's Back button step through the exercise. The same method as the Reply Test's
 * `use-reply-test.ts`, apart from its state; that page is live, so it keeps its own copy for now.
 * The caller's state stays in charge: it only accepts positions whose data exists.
 */
export function useStepHistory({ position, reachable, goTo }: { position: number; reachable: (wanted: number) => number; goTo: (position: number) => void }) {
  const navigationType = useNavigationType();
  const location = useLocation();
  const navigate = useNavigate();
  const entry = useMemo(() => (location.state ?? {}) as Entry, [location.state]);

  // Every screen starts at its top, so the browser mustn't restore an old scroll position.
  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    return () => { window.history.scrollRestoration = 'auto'; };
  }, []);

  const entryKey = useRef(location.key);
  /** True between Start over and the browser arriving back at the first entry. */
  const rewinding = useRef(false);
  const writeEntry = (next: number, forward: boolean) =>
    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: !forward,
      state: (forward
        ? { briefingStep: next, depth: (entry.depth ?? 0) + 1, previous: entry.briefingStep ?? 0 }
        : { ...entry, briefingStep: next }) satisfies Entry,
    });

  useEffect(() => {
    if (location.key === entryKey.current) return;
    entryKey.current = location.key;
    if (navigationType !== 'POP') return;
    rewinding.current = false;
    const wanted = entry.briefingStep ?? 0;
    const target = reachable(wanted);
    goTo(target);
    // Forward can land on a step that no longer exists while the screen stays the same, so
    // the effect below won't correct it. Return to the entry the learner came from.
    if (target === position && target !== wanted) {
      if (entry.depth && entry.previous === target) navigate(-1);
      else writeEntry(target, false);
    }
    // Runs when the URL entry changes. Everything else it reads is current by then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  const syncEntry = (forward: boolean) => {
    const current = entry.briefingStep ?? 0;
    if (current === position || rewinding.current) return;
    writeEntry(position, forward && position > current);
  };
  // A restored run corrects its entry after mounting, once the router is listening.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => syncEntry(false), []);
  // Later steps write theirs before the browser paints, so a quick Back press can't beat them.
  const mounted = useRef(false);
  useLayoutEffect(() => {
    if (mounted.current) syncEntry(true);
    mounted.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position]);

  const back = useCallback(() => {
    const { previous } = entry;
    const ours = entry.briefingStep === position && !!entry.depth && previous !== undefined;
    if (ours && previous !== position && reachable(previous) === previous) navigate(-1);
    else goTo(position - 1);
  }, [entry, goTo, navigate, position, reachable]);

  /** Goes back to our first entry, so Back then leaves the page instead of replaying old steps. */
  const rewind = useCallback(() => {
    if (!entry.depth) return;
    rewinding.current = true;
    navigate(-entry.depth);
  }, [entry.depth, navigate]);

  return { back, rewind };
}
