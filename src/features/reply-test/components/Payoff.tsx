import { useEffect, useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DraftPair } from '../core';
import { LAPTOPS, PREFERENCE_TEXT, PROVIDER_NAMES, combinationOf, whatChanged } from '../core';
import type { LiveDrafts, LiveFailure } from '../live-drafts';
import { LiveError } from '../live-drafts';
import type { TestState, Vote } from '../state-machine';
import { comparedPreferences } from '../state-machine';
import { EmailDraft, Situation } from './Email';
import { InternSays } from './Intern';
import { ScreenHeading, secondaryButton } from './ui';

const REACTIONS: Record<'kept' | 'changed', Record<Vote, string>> = {
  kept: { with: 'Then I’ll add that instruction to your card.', without: 'Then your card says to keep that style.' },
  changed: { with: 'Then your card is ready to use.', without: 'Fair enough, both work. You can still go back and change your feedback.' },
};

export function Payoff({ state, onVote, live, sessionId }: { state: TestState; onVote: (v: Vote) => void; live: LiveDrafts | null; sessionId: string }) {
  const { asIs, vote } = state;
  const applied = comparedPreferences(state);
  const noted = applied.map((p) => PREFERENCE_TEXT[p].noted).join(', ');
  const written: DraftPair = { without: LAPTOPS.drafts.none, with: LAPTOPS.drafts[combinationOf(applied)] };
  const [fromModel, setFromModel] = useState<DraftPair | null>(null);
  const drafts = fromModel ?? written;
  return (
    <>
      <ScreenHeading eyebrow="A new email, for someone else">{asIs ? 'What one instruction can do' : 'Your intern remembered'}</ScreenHeading>
      <InternSays pose="helpful" cheer>
        {asIs ? 'You liked my style, so I kept it. Here’s a new email two ways: with one extra instruction, then in my usual style.' : `I remembered your feedback and applied it to this new task. My notes say: ${noted}.`}
      </InternSays>
      <Situation task={LAPTOPS} title={`To ${LAPTOPS.recipient}`} />

      <div className="grid gap-4 sm:grid-cols-2">
        <EmailDraft testId="draft-with" className="border-primary" title={asIs ? 'With “status first”' : 'With your feedback'} text={drafts.with}>
          {/* These lines describe the written drafts. A model's own wording can differ. */}
          {!fromModel && (
            <ul data-testid="changes" className="mb-3 space-y-1 text-sm">
              {whatChanged(applied, drafts).map((line) => (
                <li key={line} className="flex gap-2"><Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{line}</li>
              ))}
            </ul>
          )}
        </EmailDraft>
        <EmailDraft testId="draft-without" title={asIs ? 'My usual style' : 'Without it'} text={drafts.without} />
      </div>

      <section aria-labelledby="vote" className="mt-6">
        <h2 id="vote" className="font-semibold">Which would you send?</h2>
        <div role="group" aria-labelledby="vote" className="mt-2 flex flex-wrap gap-2">
          {([['with', asIs ? 'Status first' : 'With feedback'], ['without', asIs ? 'Usual style' : 'Without it']] as const).map(([choice, label]) => (
            <button key={choice} type="button" aria-pressed={vote === choice} onClick={() => onVote(choice)} className={cn(secondaryButton, 'min-h-12 min-w-0 flex-1', vote === choice && 'border-primary bg-primary/15 forced-colors:border-[Highlight]')}>
              {vote === choice && <Check aria-hidden className="h-4 w-4 shrink-0 text-primary" />} {label}
            </button>
          ))}
        </div>
        <p role="status" className={cn('text-sm', vote ? 'mt-2' : 'sr-only')}>{vote && REACTIONS[asIs ? 'kept' : 'changed'][vote]}</p>
      </section>

      <section aria-labelledby="how" className="mt-6">
        <h2 id="how" className="font-semibold">How this works in a real AI tool</h2>
        <p className="mt-1 leading-relaxed text-muted-foreground">The AI itself doesn’t change. Your feedback is saved as written instructions, and they go in with each new task.</p>
        <p className="mt-3 text-sm text-muted-foreground">{fromModel && live ? `Both drafts were just written by ${PROVIDER_NAMES[live.provider]}’s AI model. Only the instructions differed.` : 'Both drafts are examples we wrote in advance. No live AI.'}</p>
      </section>
      {live && <LiveButton live={live} applied={applied} sessionId={sessionId} done={!!fromModel} onDrafts={setFromModel} />}
    </>
  );
}

const FAILED: Record<LiveFailure, string> = {
  busy: 'The live AI has reached its limit for now. The written examples above still show the idea.',
  unavailable: 'The live AI didn’t give a usable answer. The written examples above still show the idea.',
};

/** Shown only when a provider is configured. The exercise never needs it. */
function LiveButton({ live, applied, sessionId, done, onDrafts }: { live: LiveDrafts; applied: ReturnType<typeof comparedPreferences>; sessionId: string; done: boolean; onDrafts: (d: DraftPair) => void }) {
  const [status, setStatus] = useState<LiveFailure | null>(null);
  const [waiting, setWaiting] = useState(false);
  const request = useRef<AbortController>();
  useEffect(() => () => request.current?.abort(), []);
  const name = PROVIDER_NAMES[live.provider];
  const run = async () => {
    const controller = new AbortController();
    request.current = controller;
    setWaiting(true);
    setStatus(null);
    try {
      const drafts = await live.write(applied, sessionId, controller.signal);
      if (!controller.signal.aborted) onDrafts(drafts);
    } catch (error) {
      if (!controller.signal.aborted) setStatus(error instanceof LiveError ? error.reason : 'unavailable');
    } finally {
      if (!controller.signal.aborted) setWaiting(false);
    }
  };
  return (
    <div className="mt-5">
      {!done && (
        <>
          <button type="button" onClick={run} disabled={waiting} className={secondaryButton}>
            {waiting && <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />} {waiting ? 'Writing…' : `Watch ${name}’s AI write both`}
          </button>
          <p className="mt-2 text-sm text-muted-foreground">Optional. Sends this made-up situation and your choices to {name}. Nothing else.</p>
        </>
      )}
      <p role="status" data-testid="live-status" className={cn('text-sm', !status && !done ? 'sr-only' : 'mt-2')}>
        {done ? 'Done. Both drafts above are new.' : status && FAILED[status]}
      </p>
    </div>
  );
}
