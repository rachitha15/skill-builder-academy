import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Analytics } from './analytics';
import { BlindCheck } from './components/BlindCheck';
import { Consequence } from './components/Consequence';
import { ImproveBrief } from './components/ImproveBrief';
import { PromptCard } from './components/PromptCard';
import { SetupGuide } from './components/SetupGuide';
import { SpotTheLine } from './components/SpotTheLine';
import { TrainIntern } from './components/TrainIntern';
import { CopyButton, ScreenHeading, focusRing, primaryButton, secondaryButton } from './components/ui';
import { CHALLENGE, PROMPT_CARD } from './core';
import { feedbackFor } from './feedback';
import { newId } from './new-id';
import type { Answer } from './state-machine';
import { CARD, SKIP, UNSURE, verdictFor } from './state-machine';
import type { StyleDraft } from './style-draft';
import { EMPTY_STYLE, instructionsOf, isUntouched } from './style-draft';
import type { Stylist } from './stylist';
import { useReplyTest } from './use-reply-test';
import { useStickyBarClearance } from './use-sticky-bar-clearance';

const STEP_NAMES = ['Spot the problem', 'Fix the brief', 'See what changes', 'Take the prompt'];

export function ReplyTest({ stylist, analytics }: { stylist: Stylist | null; analytics: Analytics }) {
  const test = useReplyTest(analytics);
  const { state, screen } = test;
  const { position, answer, goal, check } = state;
  const main = useRef<HTMLElement>(null);
  const promptBox = useRef<HTMLTextAreaElement>(null);
  const instructionsBox = useRef<HTMLTextAreaElement>(null);
  // Typed text lives here only: it survives moving between screens, not a refresh.
  const [prompt, setPrompt] = useState(PROMPT_CARD);
  const [style, setStyle] = useState<StyleDraft>(EMPTY_STYLE);
  const [sessionId] = useState(newId);
  const styleGoal = goal ?? 'decide';

  // New screen: start at the top and tell screen readers where they are.
  const view = `${state.startedAt}:${position}:${check.id}`;
  // Another page may have left the window scrolled.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  const previous = useRef(view);
  useEffect(() => {
    if (previous.current === view) return;
    previous.current = view;
    window.scrollTo(0, 0);
    main.current?.querySelector<HTMLElement>('[data-screen-heading]')?.focus({ preventScroll: true });
  }, [view]);

  // Buttons and lines change under the finger, so the second tap of a double tap could
  // answer or skip something on the new screen. Ignore the pointer briefly after each change.
  const stage = `${view}:${answer !== null}:${check.answer !== null}`;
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

  const restart = () => {
    setPrompt(PROMPT_CARD);
    setStyle(EMPTY_STYLE);
    test.restart();
  };
  const wide = cn(primaryButton, 'min-w-0 flex-1 basis-40 break-words');
  const pass = (onAnswer: (a: Answer) => void) => (
    <>
      <button type="button" className={cn(secondaryButton, 'min-h-12 flex-1')} onClick={() => onAnswer(UNSURE)}>I’m not sure</button>
      <button type="button" className={cn(secondaryButton, 'min-h-12 flex-1')} onClick={() => onAnswer(SKIP)}>Skip</button>
    </>
  );
  const toCard = <button type="button" className={wide} onClick={test.back}>Back to my prompt</button>;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <nav aria-label="Site" className="border-b border-border/50">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-4 px-4 py-1 sm:px-6">
          <Link to="/" aria-label="Untutorial home" className={cn('inline-flex min-h-11 items-center rounded font-display text-lg font-bold text-foreground', focusRing)}>
            un<span className="text-primary">tutorial</span>
          </Link>
          {(position > 0 || answer !== null) && (
            <button type="button" onClick={restart} className={cn('inline-flex min-h-11 items-center gap-2 rounded px-2 text-sm text-muted-foreground transition-colors hover:text-foreground', focusRing)}>
              <RotateCcw aria-hidden className="h-4 w-4" /> Start over
            </button>
          )}
        </div>
      </nav>

      <main ref={main} className={cn('mx-auto w-full max-w-2xl flex-1 px-4 pb-10 pt-4 sm:px-6 sm:pt-8', settling && 'pointer-events-none')}>
        {position <= CARD && (
          <div aria-hidden className="mb-4 grid grid-cols-4 gap-1.5">
            {STEP_NAMES.map((name, i) => <span key={name} className={cn('h-1 rounded-full forced-color-adjust-none', i <= position ? 'bg-primary forced-colors:bg-[Highlight]' : 'bg-muted forced-colors:bg-[GrayText]')} />)}
          </div>
        )}
        {position <= CARD && <p className="sr-only">Step {position + 1} of 4: {STEP_NAMES[position]}</p>}

        {screen === 'spot' && (
          <>
            <ScreenHeading>Would you send this email?</ScreenHeading>
            <SpotTheLine
              key={state.startedAt}
              situation={CHALLENGE}
              answer={answer}
              onAnswer={test.answer}
              feedback={answer === null ? null : feedbackFor(answer, CHALLENGE.draft)}
            />
          </>
        )}
        {screen === 'brief' && <ImproveBrief goal={goal} onGoal={test.chooseGoal} />}
        {screen === 'result' && goal && answer !== null && <Consequence goal={goal} verdict={verdictFor(answer, CHALLENGE.draft)} />}
        {screen === 'card' && <PromptCard goal={goal} finished={goal !== null && !state.skippedToCard} value={prompt} onChange={setPrompt} target={promptBox} onOpen={test.open} />}
        {screen === 'style' && (
          <TrainIntern
            value={style}
            goal={styleGoal}
            onChange={setStyle}
            stylist={stylist}
            sessionId={sessionId}
            target={instructionsBox}
            onPersonalized={(method) => analytics.track('style_personalized', { method })}
          />
        )}
        {screen === 'check' && <BlindCheck id={check.id} answer={check.answer} onAnswer={test.answerCheck} onPick={test.pickCheck} />}
        {screen === 'setup' && (
          <SetupGuide instructions={instructionsOf(style, styleGoal)} starter={isUntouched(style)} onCopied={() => analytics.track('workflow_copied')} onOpenStyle={() => test.open('style')} />
        )}

        {(screen === 'spot' || screen === 'brief') && (
          <button type="button" onClick={test.skipToCard} className={cn('mt-6 inline-flex min-h-11 items-center rounded text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground', focusRing)}>
            Just want the prompt? Go straight to it
          </button>
        )}
      </main>

      {/* Sticky only when there's height to spare: not in landscape or with very large text. */}
      <div ref={bar} className="z-10 border-t border-border bg-background/95 backdrop-blur-sm [@media(min-height:30em)]:sticky [@media(min-height:30em)]:bottom-0">
        <div className={cn('mx-auto flex max-w-2xl flex-wrap items-start gap-3 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6', settling && 'pointer-events-none')}>
          {position > 0 && (
            <button type="button" onClick={test.back} aria-label="Back" className={cn(secondaryButton, 'min-h-12 px-4')}>
              <ArrowLeft aria-hidden className="h-5 w-5" /> <span className="hidden sm:inline">Back</span>
            </button>
          )}
          {screen === 'spot' && (answer === null ? pass(test.answer) : <Next onClick={test.next}>Fix the brief</Next>)}
          {screen === 'brief' && (goal ? <Next onClick={test.next}>See what changes</Next> : <button type="button" disabled className={wide}>Pick one to continue</button>)}
          {screen === 'result' && <Next onClick={test.next}>Take the prompt</Next>}
          {screen === 'card' && <CopyButton primary className="min-w-0 flex-1 basis-40" text={prompt} target={promptBox} label="Copy the prompt" onCopied={() => analytics.track('card_copied')} />}
          {screen === 'style' && <CopyButton primary className="min-w-0 flex-1 basis-40" text={instructionsOf(style, styleGoal)} target={instructionsBox} label="Copy my instructions" onCopied={() => analytics.track('style_copied')} />}
          {screen === 'check' && (check.answer === null ? pass(test.answerCheck) : toCard)}
          {screen === 'setup' && toCard}
        </div>
      </div>
    </div>
  );
}

function Next({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className={cn(primaryButton, 'min-w-0 flex-1 basis-40 break-words')}>
      {children} <ArrowRight aria-hidden className="h-5 w-5 shrink-0" />
    </button>
  );
}
