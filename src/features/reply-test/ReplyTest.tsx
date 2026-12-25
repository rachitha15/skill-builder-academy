import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Loader2, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Analytics } from './analytics';
import { DecisionAndTone } from './components/DecisionAndTone';
import { LandingRolePicker } from './components/LandingRolePicker';
import { PlaybookExport } from './components/PlaybookExport';
import { RevealAndCompare } from './components/RevealAndCompare';
import { ScenarioAndDraft } from './components/ScenarioAndDraft';
import { ModeBadge, Panel, focusRing, primaryButton, secondaryButton } from './components/ui';
import { buildPlaybook } from './playbook';
import type { ReplyTestService } from './service';
import { positionOf } from './state-machine';
import { useStickyBarClearance } from './use-sticky-bar-clearance';
import { useReplyTest } from './use-reply-test';

const STEP_NAMES = ['The situation', 'Your decision', 'Your reply', 'Your playbook'];

export function ReplyTest({ service, analytics }: { service: ReplyTestService; analytics: Analytics }) {
  const test = useReplyTest(service, analytics);
  const { state, dispatch, screen, roundNumber, slot, track } = test;
  const { pending, error, position } = state;
  const [expandedRounds, setExpandedRounds] = useState<Record<string, boolean>>({});
  const roundKey = `${state.exerciseId}:${roundNumber}`;
  const main = useRef<HTMLElement>(null);

  // New screen: start at the top and tell screen readers where they are.
  const previous = useRef(position);
  useEffect(() => {
    if (previous.current === position) return;
    previous.current = position;
    window.scrollTo(0, 0);
    main.current?.querySelector<HTMLElement>('[data-screen-heading]')?.focus({ preventScroll: true });
  }, [position]);

  // The main button stays put while its job changes, so the second tap of a double tap
  // would skip a screen, or pick an answer on the new one. Both ignore the pointer
  // briefly after each change.
  const [settling, setSettling] = useState(false);
  const settledAt = useRef(position);
  useLayoutEffect(() => {
    if (settledAt.current === position) return;
    settledAt.current = position;
    setSettling(true);
    const timer = setTimeout(() => setSettling(false), 450);
    return () => clearTimeout(timer);
  }, [position]);

  const bar = useRef<HTMLDivElement>(null);
  useStickyBarClearance(bar);

  const errorPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorPanel.current?.focus();
  }, [error]);

  const reply = slot?.reply ?? null;
  const playbook = useMemo(
    () =>
      slot && reply
        ? buildPlaybook({
            toneId: reply.toneId,
            preferProse: reply.preferProse,
            decisionId: reply.decisionId,
            decisionLabel: slot.round.options.find((o) => o.id === reply.decisionId)?.label ?? '',
            scenarioType: slot.round.scenario.scenarioType,
            reply: reply.content,
            earlierLesson: roundNumber === 2 ? state.rounds[1]?.reply?.content.transferLesson : undefined,
          })
        : null,
    [reply, roundNumber, slot, state.rounds],
  );

  const busy = pending !== null;
  // Says where the content on this screen came from. The playbook is always built locally.
  const shownMode = screen === 'reveal' ? reply?.mode : screen === 'playbook' ? undefined : slot?.mode;
  const primary = {
    landing: { label: 'Try the Reply Test', busyLabel: 'Setting up your example', onClick: () => test.start() },
    scenario: { label: 'Make it better', busyLabel: '', onClick: () => test.goTo(position + 1) },
    decision: { label: 'Show my improved reply', busyLabel: 'Improving your reply', onClick: () => test.submitDecision() },
    reveal: { label: 'Get my writing playbook', busyLabel: '', onClick: () => test.goTo(position + 1) },
    playbook:
      roundNumber === 1
        ? { label: 'Try it on another situation', busyLabel: 'Setting up your next situation', onClick: () => test.startTransfer() }
        : { label: 'Start over with another role', busyLabel: '', onClick: test.restart },
  }[screen];
  const needsDecision = screen === 'decision' && !slot?.decisionId;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <nav aria-label="Site" className="border-b border-border/50">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-4 px-4 py-2 sm:px-6">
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

      <main ref={main} className={cn('mx-auto w-full max-w-2xl flex-1 px-4 pb-10 pt-6 sm:px-6 sm:pt-10', settling && 'pointer-events-none')}>
        {position > 0 && (
          <div className="mb-6">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {roundNumber === 2 && 'Second situation · '}Step {((position - 1) % 4) + 1} of 4: {STEP_NAMES[(position - 1) % 4]}
              </p>
              {shownMode && <ModeBadge mode={shownMode} />}
            </div>
            <div aria-hidden className="grid grid-cols-4 gap-1.5">
              {STEP_NAMES.map((name, i) => <span key={name} className={cn('h-1 rounded-full forced-color-adjust-none', i <= (position - 1) % 4 ? 'bg-primary forced-colors:bg-[Highlight]' : 'bg-muted forced-colors:bg-[GrayText]')} />)}
            </div>
          </div>
        )}

        {error && (
          <div ref={errorPanel} tabIndex={-1} role="alert" className="mb-6 rounded-lg border border-destructive/60 bg-destructive/10 p-4 outline-none">
            <p className="font-semibold">{error.message}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {error.op === 'reply'
                ? 'You can carry on with a curated reply for this same situation and decision.'
                : 'You can carry on with a curated example for the same role.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={secondaryButton} disabled={busy} onClick={() => test.recover('curated')}>Use the curated example</button>
              {error.failures < 2 && error.code !== 'EXPIRED_ROUND' && (
                <button type="button" className={secondaryButton} disabled={busy} onClick={() => test.recover('retry')}>Try again</button>
              )}
            </div>
          </div>
        )}

        {screen === 'landing' && <LandingRolePicker roleId={state.roleId} onRole={(roleId) => dispatch({ type: 'SET_ROLE', roleId })} disabled={busy} />}
        {screen === 'scenario' && slot && (
          <ScenarioAndDraft
            key={position}
            round={slot.round}
            expanded={!!expandedRounds[roundKey]}
            onExpand={() => {
              setExpandedRounds((e) => ({ ...e, [roundKey]: true }));
              track('audit_expanded', { roundNumber });
            }}
          />
        )}
        {screen === 'decision' && slot && (
          <DecisionAndTone
            key={position}
            round={slot.round}
            decisionId={slot.decisionId}
            toneId={slot.toneId}
            preferProse={slot.preferProse}
            disabled={busy}
            onDecision={(decisionId) => dispatch({ type: 'SET_DECISION', decisionId })}
            onTone={(toneId) => dispatch({ type: 'SET_TONE', toneId })}
            onProse={(preferProse) => dispatch({ type: 'SET_PROSE', preferProse })}
          />
        )}
        {screen === 'reveal' && slot && reply && <RevealAndCompare key={position} round={slot.round} reply={reply} isTransfer={roundNumber === 2} />}
        {screen === 'playbook' && playbook && (
          <>
            <PlaybookExport
              key={position}
              playbook={playbook}
              onCopied={() => track('playbook_copied', { roundNumber })}
              onDownloaded={() => track('playbook_downloaded', { roundNumber })}
              onUseful={analytics.enabled ? (usefulness) => track('usefulness_selected', { roundNumber, usefulness }) : undefined}
            />
            {roundNumber === 1 && (
              <Panel className="mt-6">
                <h2 className="font-bold">See if it sticks</h2>
                <p className="mt-1 leading-relaxed text-muted-foreground">Try the same approach on a different kind of message, with a new decision to make. It takes about two minutes.</p>
              </Panel>
            )}
            {roundNumber === 2 && state.rounds[1]?.reply && (
              <button type="button" className={cn(secondaryButton, 'mt-6 w-full')} onClick={() => test.goTo(positionOf(1, 'playbook'))}>See my first playbook</button>
            )}
          </>
        )}
      </main>

      {/* Sticky only when there's height to spare: not in landscape or with very large text. */}
      <div ref={bar} className="z-10 border-t border-border bg-background/95 backdrop-blur-sm [@media(min-height:30em)]:sticky [@media(min-height:30em)]:bottom-0">
        <div className="mx-auto max-w-2xl px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
          <div className="flex flex-wrap gap-3">
            {position > 0 && (
              <button type="button" onClick={test.back} aria-label="Back" className={cn(secondaryButton, 'min-h-12 px-4')}>
                <ArrowLeft aria-hidden className="h-5 w-5" /> <span className="hidden sm:inline">Back</span>
              </button>
            )}
            <button
              type="button"
              onClick={primary.onClick}
              disabled={busy || needsDecision}
              className={cn(primaryButton, 'min-w-0 flex-1 basis-40 break-words', settling && 'pointer-events-none')}
            >
              {busy ? <><Loader2 aria-hidden className="h-5 w-5 animate-spin motion-reduce:animate-none" /> {primary.busyLabel}</> : needsDecision ? 'Choose an option to continue' : <>{primary.label} <ArrowRight aria-hidden className="h-5 w-5 shrink-0" /></>}
            </button>
          </div>
        </div>
      </div>
      <p role="status" className="sr-only">{busy ? `${primary.busyLabel}. This can take a few seconds.` : ''}</p>
    </div>
  );
}
