import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { withSource } from '@/features/challenge/counts';
import { usePreloadedPoses } from '@/features/reply-test/components/Intern';
import { CopyButton, focusRing, primaryButton, secondaryButton } from '@/features/reply-test/components/ui';
import { useStickyBarClearance } from '@/features/reply-test/use-sticky-bar-clearance';
import type { EventName, Tracker } from './analytics';
import { arrivalSource, durationOf } from './analytics';
import { AskPip, Briefing, NewMessage, Setup, Updated } from './components/Event';
import { Elsewhere } from './components/Elsewhere';
import { Working } from './components/Working';
import { Workflow } from './components/Workflow';
import { prefersStill } from './components/motion';
import { ASK_TEXT, NEEDED, otherAnswer } from './sources';
import { GIVEN, LAST, STEP_NAMES, STEP_OF, canAsk, createState, fieldsOf, loadState, otherResult, reachable, reducer, saveState, screenAt } from './state';
import { isNewVisit, useStepHistory } from './use-step-history';
import type { Task } from './workflow';
import { workflowText } from './workflow';
import './briefing.css';

const READING_MS = 1_100;

export function BriefingTest({ tracker }: { tracker: Tracker }) {
  const location = useLocation();
  const [state, dispatch] = useReducer(reducer, undefined, () => {
    const saved = loadState();
    // Someone who finished and then follows a link here wants to start again.
    return saved && !(isNewVisit(location.state) && saved.position === LAST) ? saved : createState();
  });
  const { position, startedAt, answered, task } = state;
  const screen = screenAt(position);
  const track = useCallback((event: EventName, detail?: string) => tracker.track(startedAt, event, detail), [startedAt, tracker]);

  useEffect(() => saveState(state), [state]);
  const { back, rewind } = useStepHistory({
    position,
    reachable: useCallback((wanted: number) => reachable(state, wanted), [state]),
    goTo: useCallback((to: number) => dispatch({ type: 'GO_TO', position: to }), []),
  });
  const next = () => dispatch({ type: 'GO_TO', position: position + 1 });

  /** Pip is busy with the screen it was asked on. Going anywhere else stops it. */
  const [workingOn, setWorkingOn] = useState<string | null>(null);
  const view = `${startedAt}:${position}:${answered ?? ''}`;
  const place = `${startedAt}:${position}`;
  const working = workingOn === place;
  useEffect(() => setWorkingOn(null), [place]);
  /** The update has just happened, so the next screen shows it happening. */
  const [fresh, setFresh] = useState(false);
  useEffect(() => { if (screen !== 'updated') setFresh(false); }, [screen]);

  const restart = () => {
    setWorkingOn(null);
    dispatch({ type: 'RESTART', now: Date.now() });
    rewind();
  };

  usePreloadedPoses();
  const main = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  useStickyBarClearance(bar);

  // New screen, or a new answer on this one: start at the top and tell screen readers where they
  // are. Clearing an answer isn't either of those, so the page stays where the learner tapped.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  const previous = useRef({ place, answered });
  useEffect(() => {
    const before = previous.current;
    previous.current = { place, answered };
    if (before.place === place && (before.answered === answered || !answered)) return;
    window.scrollTo(0, 0);
    main.current?.querySelector<HTMLElement>('[data-screen-heading]')?.focus({ preventScroll: true });
  }, [answered, place]);

  // The second tap of a double tap mustn't press something that has just appeared under the finger.
  const [settling, setSettling] = useState(false);
  const buttons = `${view}:${state.messageAdded}`;
  const settledAt = useRef(buttons);
  useLayoutEffect(() => {
    if (settledAt.current === buttons) return;
    settledAt.current = buttons;
    setSettling(true);
    const timer = setTimeout(() => setSettling(false), 450);
    return () => clearTimeout(timer);
  }, [buttons]);

  // -- Usage events: fixed labels only, once per run ------------------------------------
  const opened = () => track('source-opened', screen);
  useEffect(() => {
    if (screen === 'setup') track('start', arrivalSource());
    if (screen === 'briefing') track('briefing-seen');
  }, [screen, track]);

  const ask = () => {
    window.scrollTo(0, 0);
    track('asked', state.ask!);
    setWorkingOn(place);
  };
  const askInFull = () => {
    dispatch({ type: 'ASK', ask: 'full' });
    window.scrollTo(0, 0);
    track('asked', 'full');
    setWorkingOn(place);
  };
  const answerDone = () => {
    setWorkingOn(null);
    dispatch({ type: 'ANSWERED' });
  };
  const rerunDone = () => {
    setWorkingOn(null);
    setFresh(true);
    track('update-applied');
    dispatch({ type: 'RERAN' });
  };

  // The second job's answer appears below the questions, so bring it into view.
  const { other } = state;
  const result = useRef<HTMLElement>(null);
  const askAboutOther = () => setWorkingOn(place);
  const reading = working && screen === 'elsewhere';
  useEffect(() => {
    if (!reading) return;
    const show = () => result.current?.scrollIntoView?.({ block: 'start', behavior: prefersStill() ? 'auto' : 'smooth' });
    show();
    const timer = setTimeout(() => {
      setWorkingOn(null);
      const { outcome } = otherAnswer(other.given, other.ask!);
      track('scenario-tried', outcome);
      if (outcome === 'solved') track('scenario-solved');
      dispatch({ type: 'OTHER_RAN' });
      requestAnimationFrame(() => {
        result.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
        show(); // There's more page to scroll now that the answer is on it.
      });
    }, prefersStill() ? 0 : READING_MS);
    return () => clearTimeout(timer);
  }, [other.ask, other.given, reading, track]);
  const answer = otherResult(state);

  const fields = task && fieldsOf(state, task);
  const text = task && fields ? workflowText(task, fields) : '';
  const card = useRef<HTMLDivElement>(null);
  /** Opens the text when it's copied. It shows what was taken, and a browser that blocks copying can only select text on the page. */
  const target = useMemo(() => ({
    get current() {
      const details = card.current?.closest('details');
      if (details) details.open = true;
      return card.current;
    },
  }), []);
  const chooseTask = (t: Task) => {
    dispatch({ type: 'TASK', task: t });
    track('workflow', t);
    track('complete', durationOf(Date.now() - startedAt));
  };

  const busy = <button type="button" disabled className={wide}>Pip is working…</button>;
  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <nav aria-label="Site" className="border-b border-border/50">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-4 px-4 py-1 sm:px-6">
          <Link to={withSource('/')} aria-label="Untutorial home" className={cn('inline-flex min-h-11 items-center rounded font-display text-lg font-bold text-foreground', focusRing)}>
            un<span className="text-primary">tutorial</span>
          </Link>
          {position > 0 && (
            <button type="button" onClick={restart} className={cn('inline-flex min-h-11 items-center gap-2 rounded px-2 text-sm text-muted-foreground transition-colors hover:text-foreground', focusRing)}>
              <RotateCcw aria-hidden className="h-4 w-4" /> Start over
            </button>
          )}
        </div>
      </nav>

      <main ref={main} className={cn('mx-auto w-full max-w-2xl flex-1 px-4 pb-10 pt-4 sm:px-6 sm:pt-8', settling && 'pointer-events-none')}>
        <div aria-hidden className="mb-4 grid grid-cols-5 gap-1.5">
          {STEP_NAMES.map((name, i) => <span key={name} className={cn('h-1 rounded-full forced-color-adjust-none', i <= STEP_OF[screen] ? 'bg-primary forced-colors:bg-[Highlight]' : 'bg-muted forced-colors:bg-[GrayText]')} />)}
        </div>
        <p className="sr-only">Step {STEP_OF[screen] + 1} of {STEP_NAMES.length}: {STEP_NAMES[STEP_OF[screen]]}</p>

        {screen === 'setup' && <Setup counted={tracker.enabled} onOpen={opened} />}
        {screen === 'ask' && (working
          ? <Working says={state.ask === 'full' ? 'On it. Reading both, with your question in mind.' : `“${ASK_TEXT[state.ask!]}” On it.`} steps={state.ask === 'full' ? ['Reading last week’s review', 'Reading the RSVP tracker', `Checking your rule: ${NEEDED} confirmed`, 'Noting where each fact came from'] : ['Reading last week’s review', 'Reading the RSVP tracker']} onDone={answerDone} />
          : <AskPip key={startedAt} state={state} onGive={(source) => dispatch({ type: 'GIVE', source })} onAsk={(a) => dispatch({ type: 'ASK', ask: a })} onOpen={opened} />)}
        {screen === 'briefing' && <Briefing onOpen={opened} />}
        {screen === 'message' && (working
          ? <Working says="Same request, same rule. Just the new part to read." steps={['Reading the new message', 'Finding Group C in the tracker', `Checking your rule again: ${NEEDED} confirmed`]} onDone={rerunDone} />
          : <NewMessage added={state.messageAdded} onAdd={() => dispatch({ type: 'ADD_MESSAGE' })} />)}
        {screen === 'updated' && <Updated reason={state.reason} fresh={fresh} onReason={(reason) => { track('decision', reason); dispatch({ type: 'REASON', reason }); }} onOpen={opened} />}
        {screen === 'elsewhere' && (
          <Elsewhere
            state={state} working={working} result={result} onOpen={opened}
            onGive={(source) => { setWorkingOn(null); dispatch({ type: 'OTHER_GIVE', source }); }}
            onAsk={(a) => { setWorkingOn(null); dispatch({ type: 'OTHER_ASK', ask: a }); }}
            onCheck={(check) => { track('scenario-check', check); dispatch({ type: 'OTHER_CHECK', check }); }}
          />
        )}
        {screen === 'workflow' && (
          <Workflow
            task={task} fields={fields} text={text} target={card} onTask={chooseTask} onEdit={(field, value) => dispatch({ type: 'EDIT', field, value })}
            onUse={(what) => track('files', what)} onFeedback={() => track('feedback')}
          />
        )}
      </main>

      {/* Sticky only when there's height to spare: not in landscape or with very large text. */}
      <div ref={bar} className="z-10 border-t border-border bg-background/95 backdrop-blur-sm [@media(min-height:30em)]:sticky [@media(min-height:30em)]:bottom-0">
        <div className={cn('mx-auto flex max-w-2xl flex-wrap items-start gap-3 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6', settling && 'pointer-events-none')}>
          {position > 0 && (
            <button type="button" onClick={back} aria-label="Back" className={cn(secondaryButton, 'min-h-12 px-4')}>
              <ArrowLeft aria-hidden className="h-5 w-5" /> <span className="hidden sm:inline">Back</span>
            </button>
          )}
          {working ? busy : (
            <>
              {screen === 'setup' && <Next onClick={next}>Get Pip working</Next>}
              {screen === 'ask' && (answered ? <Next onClick={askInFull}>Ask for a full briefing</Next>
                : canAsk(state) ? <Next onClick={ask}>Ask Pip</Next>
                : (state.given.length < GIVEN.length ? <Jump to="give">Give Pip both documents</Jump> : <Jump to="ask">Say what you need</Jump>))}
              {screen === 'briefing' && <Next onClick={next}>Head to the meeting</Next>}
              {screen === 'message' && (state.messageAdded ? <Next onClick={() => { window.scrollTo(0, 0); setWorkingOn(place); }}>Run it again</Next> : <Next onClick={() => dispatch({ type: 'ADD_MESSAGE' })}>Add the message</Next>)}
              {screen === 'updated' && (state.reason ? <Next onClick={next}>Try a different job</Next> : <Jump to="why">Answer your manager</Jump>)}
              {screen === 'elsewhere' && (!answer
                ? (other.given.length && other.ask ? <Next onClick={askAboutOther}>Ask Pip</Next> : (other.given.length ? <Jump to="other-ask">Choose what to ask</Jump> : <Jump to="other-give">Choose what to give Pip</Jump>))
                : answer.outcome !== 'solved' ? <button type="button" onClick={next} className={cn(secondaryButton, 'min-h-12 min-w-0 flex-1 text-base')}>Skip to my own work</button>
                : other.check ? <Next onClick={next}>Use it on my own work</Next> : <Jump to="other-check">Choose what to check</Jump>)}
              {screen === 'workflow' && (task ? <CopyButton className="min-w-0 flex-1 basis-40" text={text} target={target} label="Copy my workflow" onCopied={() => track('copied', task)} /> : <Jump to="task">Choose a task</Jump>)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const wide = cn(primaryButton, 'min-w-0 flex-1 basis-40 break-words');
function Next({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className={wide}>
      {children} <ArrowRight aria-hidden className="h-5 w-5 shrink-0" />
    </button>
  );
}
/** Says what's left to do and goes there, as it can be off screen on a phone. */
function Jump({ to, children }: { to: string; children: string }) {
  const go = () => {
    const place = document.getElementById(to);
    place?.scrollIntoView({ block: 'start', behavior: prefersStill() ? 'auto' : 'smooth' });
    (place?.matches('[role=group]') ? place : place?.parentElement)?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  };
  return <button type="button" onClick={go} className={cn(secondaryButton, 'min-h-12 min-w-0 flex-1 basis-40 text-base')}>{children} <ArrowDown aria-hidden className="h-4 w-4 shrink-0" /></button>;
}
