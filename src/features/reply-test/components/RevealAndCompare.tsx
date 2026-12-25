import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { RoundContent } from '../core';
import { getFixture, isSubstanceTag, tagLabel } from '../core';
import type { ReplyResult } from '../state-machine';
import { DraftText } from './DraftText';
import { Facts } from './Facts';
import { CopyButton, Disclosure, Panel, ScreenHeading, focusRing } from './ui';

export function RevealAndCompare({ round, reply, isTransfer }: { round: RoundContent; reply: ReplyResult; isTransfer: boolean }) {
  const [view, setView] = useState<'after' | 'before'>('after');
  const replyRef = useRef<HTMLDivElement>(null);
  const { content } = reply;
  const listed = /^- /m.test(content.improvedReply);
  return (
    <>
      <ScreenHeading eyebrow={`To: ${round.scenario.recipient.toLowerCase()}`}>Your improved reply</ScreenHeading>
      <div className="space-y-6">
        <Panel aria-label="Compare the drafts">
          <div role="group" aria-label="Choose a version" className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-1 rounded-md bg-muted p-1">
            {([['after', 'Improved reply'], ['before', 'First draft']] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => setView(id)}
                className={cn('min-h-11 rounded px-2 text-sm font-semibold transition-colors', view === id ? 'bg-background text-foreground forced-colors:underline' : 'text-muted-foreground hover:text-foreground', focusRing)}
              >
                {label}
              </button>
            ))}
          </div>
          {view === 'after' ? (
            <>
              <div ref={replyRef} data-testid="improved-reply" className="whitespace-pre-wrap break-words text-lg leading-relaxed">{content.improvedReply}</div>
              <CopyButton className="mt-4" text={content.improvedReply} target={replyRef} label="Copy this reply" />
            </>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted-foreground">Illustrative AI-style draft (contains intentional weaknesses)</p>
              <div className="whitespace-pre-wrap break-words leading-relaxed text-foreground/80"><DraftText text={round.baseline} /></div>
            </>
          )}
        </Panel>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Review facts and commitments before sending in your own work.
          {!reply.preferProse && !listed && ' You’re open to lists, but this reply is short enough to work without one.'}
        </p>

        {content.remainingAssumptions.length > 0 && (
          <Panel aria-labelledby="assumptions-heading" className="border-secondary/50">
            <h2 id="assumptions-heading" className="mb-1 font-bold">Still unconfirmed</h2>
            {content.remainingAssumptions.map((a) => <p key={a} className="leading-relaxed text-muted-foreground">{a}</p>)}
          </Panel>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <section>
            <h2 className="mb-1 text-lg font-bold">What AI added</h2>
            <p className="leading-relaxed text-muted-foreground">{content.aiContribution}</p>
          </section>
          <section>
            <h2 className="mb-1 text-lg font-bold">What you decided</h2>
            <p className="leading-relaxed text-muted-foreground">{content.humanDecision}</p>
          </section>
        </div>

        <section>
          <h2 className="mb-3 text-lg font-bold">Why this reads better</h2>
          <ul className="space-y-3">
            {content.changes.map((c, i) => (
              <li key={i} className="rounded-lg border border-border p-4">
                <p className={cn('mb-2 text-sm font-semibold', isSubstanceTag(c.tag) || c.tag === 'useful_addition' ? 'text-primary' : 'text-secondary')}>{tagLabel(c.tag)}</p>
                {c.before && <p className="break-words leading-relaxed text-muted-foreground"><span className="font-semibold text-foreground">{c.after ? 'Before: ' : 'Removed: '}</span><del className="decoration-muted-foreground/70">{c.before}</del></p>}
                {c.after && <p className="mt-1 break-words leading-relaxed"><span className="font-semibold">{c.before ? 'After: ' : 'Added: '}</span><ins className="no-underline">{c.after}</ins></p>}
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{c.why}</p>
              </li>
            ))}
          </ul>
        </section>

        {isTransfer && <JudgmentCheck round={round} />}

        <div className="space-y-3">
          <Disclosure summary="Check another approach">
            <p className="leading-relaxed text-muted-foreground">{content.alternativeNote}</p>
            <p className="mt-2 text-sm text-muted-foreground">Go back to change your decision and see that reply.</p>
          </Disclosure>
          <Disclosure summary="Check the source facts"><Facts facts={round.scenario.facts} /></Disclosure>
        </div>
      </div>
    </>
  );
}

/** Optional one-tap reflection after the transfer round. Nothing depends on it. */
function JudgmentCheck({ round }: { round: RoundContent }) {
  const [answer, setAnswer] = useState<number | null>(null);
  const { judgmentCall } = getFixture(round.scenario.roleId, round.scenario.roundNumber);
  const options = ['Cutting the filler phrases', judgmentCall, 'Shortening the message'];
  const correct = 1;
  return (
    <Panel aria-labelledby="check-heading">
      <h2 id="check-heading" className="text-lg font-bold">What still needed your judgment?</h2>
      <p className="mb-3 text-sm text-muted-foreground">Optional, one tap.</p>
      <div className="space-y-2">
        {options.map((label, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={answer === i}
            onClick={() => setAnswer(i)}
            className={cn('min-h-11 w-full rounded-md border px-4 py-2.5 text-left font-medium transition-colors', answer === i ? 'border-primary bg-primary/10 forced-colors:border-[Highlight]' : 'border-foreground/20 hover:border-foreground/40', focusRing)}
          >
            {label}
          </button>
        ))}
      </div>
      <p role="status" className={cn('leading-relaxed', answer === null ? 'sr-only' : 'mt-3')}>
        {answer !== null && (answer === correct
          ? 'Yes. It depends on people and consequences the facts don’t settle, so it stays with you.'
          : `AI can do that part well. What it couldn’t settle was this: ${judgmentCall.charAt(0).toLowerCase()}${judgmentCall.slice(1)}.`)}
      </p>
    </Panel>
  );
}
