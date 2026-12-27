import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Analytics } from './analytics';
import { Feedback } from './components/Feedback';
import { InstructionCard } from './components/InstructionCard';
import { usePreloadedPoses } from './components/Intern';
import { Meet } from './components/Meet';
import { Payoff } from './components/Payoff';
import { CopyButton, focusRing, primaryButton, secondaryButton } from './components/ui';
import { buildCard } from './core';
import type { LiveDrafts } from './live-drafts';
import { newId } from './new-id';
import { cardPreferences, hasFeedback } from './state-machine';
import { useReplyTest } from './use-reply-test';
import { useStickyBarClearance } from './use-sticky-bar-clearance';

const STEP_NAMES = ['Meet your intern', 'Give feedback', 'Give it a new email', 'Take it with you'];

export function ReplyTest({ live, analytics }: { live: LiveDrafts | null; analytics: Analytics }) {
  const test = useReplyTest(analytics);
  const { state, screen } = test;
  const { position, asIs, vote } = state;
  const main = useRef<HTMLElement>(null);
  const cardText = useRef<HTMLDivElement>(null);
  const [sessionId] = useState(newId);
  const card = buildCard(cardPreferences(state));
  usePreloadedPoses();

  // New screen: start at the top and tell screen readers where they are.
  const view = `${state.startedAt}:${position}`;
  // Another page may have left the window scrolled.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  const previous = useRef(view);
  useEffect(() => {
    if (previous.current === view) return;
    previous.current = view;
    window.scrollTo(0, 0);
    main.current?.querySelector<HTMLElement>('[data-screen-heading]')?.focus({ preventScroll: true });
  }, [view]);

  // Buttons change under the finger, so the second tap of a double tap could choose or skip
  // something on the new screen. Ignore the pointer briefly after each change.
  const stage = `${view}:${vote !== null}`;
  const [settling, setSettling] = useState(false);
  const settledAt = useRef(stage);
  useLayoutEffect(() => {
    if (settledAt.current === stage) return;
    settledAt.current = stage;
    setSettling(true);
    const timer = setTimeout(() => setSettling(false), 450);
    return () => clearTimeout(timer);
  }, [stage]);

  const bar = useRef<HTMLDivElement>(null);
  useStickyBarClearance(bar);

  // The vote buttons disappear once used, so hand their focus to what replaces them.
  const afterVote = useRef<HTMLDivElement>(null);
  const cast = (choice: 'with' | 'without') => {
    test.vote(choice);
    requestAnimationFrame(() => afterVote.current?.focus({ preventScroll: true }));
  };
  const reaction = asIs
    ? vote === 'with' ? 'Then I’ll add that instruction to your card.' : 'Then your card says to keep that style.'
    : vote === 'with' ? 'Then your card is ready to use.' : 'Fair enough, both work. You can still change your feedback.';

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <nav aria-label="Site" className="border-b border-border/50">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-4 px-4 py-1 sm:px-6">
          <Link to="/" aria-label="Untutorial home" className={cn('inline-flex min-h-11 items-center rounded font-display text-lg font-bold text-foreground', focusRing)}>
            un<span className="text-primary">tutorial</span>
          </Link>
          {position > 0 && (
            <button type="button" onClick={test.restart} className={cn('inline-flex min-h-11 items-center gap-2 rounded px-2 text-sm text-muted-foreground transition-colors hover:text-foreground', focusRing)}>
              <RotateCcw aria-hidden className="h-4 w-4" /> Start over
            </button>
          )}
        </div>
      </nav>

      <main ref={main} className={cn('mx-auto w-full max-w-2xl flex-1 px-4 pb-10 pt-4 sm:px-6 sm:pt-8', settling && 'pointer-events-none')}>
        <div aria-hidden className="mb-4 grid grid-cols-4 gap-1.5">
          {STEP_NAMES.map((name, i) => <span key={name} className={cn('h-1 rounded-full forced-color-adjust-none', i <= position ? 'bg-primary forced-colors:bg-[Highlight]' : 'bg-muted forced-colors:bg-[GrayText]')} />)}
        </div>
        <p className="sr-only">Step {position + 1} of 4: {STEP_NAMES[position]}</p>

        {screen === 'meet' && <Meet />}
        {screen === 'feedback' && <Feedback key={state.startedAt} state={state} onToggle={test.toggle} onAsIs={test.toggleAsIs} />}
        {screen === 'payoff' && <Payoff state={state} live={live} sessionId={sessionId} />}
        {screen === 'card' && <InstructionCard card={card} target={cardText} analytics={analytics} />}
      </main>

      {/* Sticky only when there's height to spare: not in landscape or with very large text. */}
      <div ref={bar} className="z-10 border-t border-border bg-background/95 backdrop-blur-sm [@media(min-height:30em)]:sticky [@media(min-height:30em)]:bottom-0">
        <div className={cn('mx-auto flex max-w-2xl flex-wrap items-start gap-3 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6', settling && 'pointer-events-none')}>
          {position > 0 && (
            <button type="button" onClick={test.back} aria-label="Back" className={cn(secondaryButton, 'min-h-12 px-4')}>
              <ArrowLeft aria-hidden className="h-5 w-5" /> <span className="hidden sm:inline">Back</span>
            </button>
          )}
          {screen === 'meet' && <Next onClick={test.next}>Give your intern feedback</Next>}
          {screen === 'feedback' && (hasFeedback(state)
            ? <Next onClick={test.next}>Give it a new email</Next>
            : <button type="button" disabled className={wide}>Pick one to continue</button>)}
          {screen === 'payoff' && (vote === null ? (
            <div role="group" aria-labelledby="vote" className="min-w-0 flex-1 basis-40">
              <p id="vote" className="mb-2 flex flex-wrap items-center justify-between gap-x-3 font-semibold">Which would you send?
                <button type="button" onClick={test.next} className={cn('-my-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded text-sm font-normal text-muted-foreground underline underline-offset-4 hover:text-foreground', focusRing)}>Skip</button>
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={cn(secondaryButton, 'min-h-12 flex-1')} onClick={() => cast('with')}>{asIs ? 'Status first' : 'With feedback'}</button>
                <button type="button" className={cn(secondaryButton, 'min-h-12 flex-1')} onClick={() => cast('without')}>{asIs ? 'Usual style' : 'Without it'}</button>
              </div>
            </div>
          ) : (
            <div ref={afterVote} tabIndex={-1} className="min-w-0 flex-1 basis-40 outline-none">
              <p role="status" className="mb-2 text-sm">{reaction}</p>
              <Next className="w-full" onClick={test.next}>Get my instructions</Next>
            </div>
          ))}
          {screen === 'card' && <CopyButton primary className="min-w-0 flex-1 basis-40" text={card} target={cardText} label="Copy my instructions" onCopied={() => analytics.track('instructions_copied')} />}
        </div>
      </div>
    </div>
  );
}

const wide = cn(primaryButton, 'min-w-0 flex-1 basis-40 break-words');

function Next({ onClick, children, className }: { onClick: () => void; children: string; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn(wide, className)}>
      {children} <ArrowRight aria-hidden className="h-5 w-5 shrink-0" />
    </button>
  );
}
