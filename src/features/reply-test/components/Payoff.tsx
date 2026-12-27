import { useEffect, useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DraftPair } from '../core';
import { LAPTOPS, PREFERENCE_TEXT, PROVIDER_NAMES, combinationOf, whatChanged } from '../core';
import type { LiveDrafts, LiveFailure } from '../live-drafts';
import { LiveError } from '../live-drafts';
import type { TestState } from '../state-machine';
import { comparedPreferences } from '../state-machine';
import { EmailDraft, Situation } from './Email';
import { InternSays } from './Intern';
import { ScreenHeading, secondaryButton } from './ui';

export function Payoff({ state, live, sessionId }: { state: TestState; live: LiveDrafts | null; sessionId: string }) {
  const { asIs } = state;
  const applied = comparedPreferences(state);
  const noted = applied.map((p) => PREFERENCE_TEXT[p].noted).join(', ');
  const written: DraftPair = { without: LAPTOPS.drafts.none, with: LAPTOPS.drafts[combinationOf(applied)] };
  const [fromModel, setFromModel] = useState<DraftPair | null>(null);
  const drafts = fromModel ?? written;
  return (
    <>
      <ScreenHeading eyebrow="A new email, for someone else">{asIs ? 'What one instruction can do' : 'Your intern remembered'}</ScreenHeading>
      <InternSays pose="helpful" cheer>
        {asIs ? 'You liked my style, so I kept it. Here’s the same email with one instruction added.' : `I remembered your feedback and applied it to this new task: ${noted}.`}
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

      <section aria-labelledby="how" className="mt-6">
        <h2 id="how" className="font-semibold">{asIs ? 'Why it changed' : 'How it remembered'}</h2>
        <p className="mt-1 leading-relaxed text-muted-foreground">
          {asIs ? 'The facts are the same in both. Only a written instruction was added.' : 'The AI itself didn’t change. Your taps became written instructions, and they went in with the new task.'}
          {' '}Save instructions like these in your own AI tool and its first drafts can start this way too.
        </p>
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
