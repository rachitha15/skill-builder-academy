import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useBrowserState } from '@/features/challenge/api';
import { withSource } from '@/features/challenge/counts';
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
  const { position, asIs } = state;
  const main = useRef<HTMLElement>(null);
  const cardText = useRef<HTMLDivElement>(null);
  const [sessionId] = useState(newId);
  const card = buildCard(cardPreferences(state), asIs);
  usePreloadedPoses();
  // With the card copied, joining is the next thing to do.
  const { joined } = useBrowserState();
  const [copied, setCopied] = useState<number | null>(null);
  const inviting = copied === state.startedAt && !joined;

  // The form has its own button, so this one is only for when it's out of sight. Someone who has just left has no form.
  const [form, setForm] = useState<'none' | 'away' | 'here'>('none');
  const view = `${state.startedAt}:${position}`;
  useEffect(() => {
    setForm('none');
    const email = inviting ? document.querySelector('#join-challenge input[name=email]') : null;
    if (!email) return;
    if (!('IntersectionObserver' in window)) return setForm('away');
    const observer = new IntersectionObserver(([entry]) => setForm(entry.isIntersecting ? 'here' : 'away'));
    observer.observe(email);
    return () => observer.disconnect();
  }, [inviting, view]);

  // New screen: start at the top and tell screen readers where they are.
  // Another page may have left the window scrolled.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  const previous = useRef(view);
  useEffect(() => {
    if (previous.current === view) return;
    previous.current = view;
    window.scrollTo(0, 0);
    main.current?.querySelector<HTMLElement>('[data-screen-heading]')?.focus({ preventScroll: true });
  }, [view]);

  // The next screen's button lands under the finger, so the second tap of a double tap could
  // skip it. Ignore the pointer briefly after each change, and when the button to join appears.
  const [settling, setSettling] = useState(false);
  const buttons = `${view}:${inviting}`;
  const settledAt = useRef(buttons);
  useLayoutEffect(() => {
    if (settledAt.current === buttons) return;
    settledAt.current = buttons;
    setSettling(true);
    const timer = setTimeout(() => setSettling(false), 450);
    return () => clearTimeout(timer);
  }, [buttons]);

  const bar = useRef<HTMLDivElement>(null);
  useStickyBarClearance(bar);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <nav aria-label="Site" className="border-b border-border/50">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-4 px-4 py-1 sm:px-6">
          <Link to={withSource('/')} aria-label="Untutorial home" className={cn('inline-flex min-h-11 items-center rounded font-display text-lg font-bold text-foreground', focusRing)}>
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

        {screen === 'meet' && <Meet counted={analytics.enabled} />}
        {screen === 'feedback' && <Feedback key={state.startedAt} state={state} onToggle={test.toggle} onAsIs={test.toggleAsIs} bar={bar} />}
        {screen === 'payoff' && <Payoff state={state} onVote={test.vote} live={live} sessionId={sessionId} />}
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
          {screen === 'payoff' && <Next onClick={test.next}>Get my instructions</Next>}
          {screen === 'card' && (
            <CopyButton
              className={form === 'away' ? 'min-w-24' : 'min-w-0 flex-1 basis-40'} text={card} target={cardText} label="Copy my instructions" quiet={form !== 'none'}
              onCopied={() => { setCopied(state.startedAt); analytics.track('instructions_copied'); }}
            />
          )}
          {screen === 'card' && form === 'away' && <button type="button" onClick={showJoin} className={wide}>Join challenge</button>}
        </div>
      </div>
    </div>
  );
}

function showJoin() {
  const section = document.getElementById('join-challenge');
  section?.scrollIntoView({ block: 'start' });
  section?.querySelector<HTMLElement>('input[name=email]')?.focus({ preventScroll: true });
}

const wide = cn(primaryButton, 'min-w-0 flex-1 basis-40 break-words');

function Next({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className={wide}>
      {children} <ArrowRight aria-hidden className="h-5 w-5 shrink-0" />
    </button>
  );
}
