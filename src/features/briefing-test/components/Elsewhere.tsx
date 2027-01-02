import type { RefObject } from 'react';
import { cn } from '@/lib/utils';
import { Choice } from '@/features/reply-test/components/Feedback';
import { InternSays } from '@/features/reply-test/components/Intern';
import { Panel, ScreenHeading } from '@/features/reply-test/components/ui';
import type { Check, OtherAsk, OtherId } from '../sources';
import { CHECKS, CHECK_TEXT, OTHER_ASKS, OTHER_ASK_TEXT, OTHER_SOURCES } from '../sources';
import type { State } from '../state';
import { otherResult } from '../state';
import { DemoNote } from './Event';
import { Reply } from './Reply';
import { ClaimItem, SourceCard } from './Sources';

/** The learner builds the setup this time. Pip answers from exactly what it is given. */
export function Elsewhere({ state, working, result, onGive, onAsk, onCheck, onOpen }: {
  state: State; working: boolean; result: RefObject<HTMLElement>; onGive: (s: OtherId) => void; onAsk: (a: OtherAsk) => void; onCheck: (c: Check) => void; onOpen: () => void;
}) {
  const { given, ask, check } = state.other;
  const answer = otherResult(state);
  const solved = answer?.outcome === 'solved';
  return (
    <>
      <ScreenHeading eyebrow="A different job">Your turn to brief Pip</ScreenHeading>
      <InternSays pose="helpful">No hints from me this time. I’ll use only what you give me.</InternSays>
      <section aria-label="The situation" className="mb-6 border-l-2 border-primary pl-4 leading-snug">
        <p>It’s Friday, and you run a support team. Before you go home, you have to confirm <strong>who’s covering Saturday</strong>.</p>
      </section>
      <section aria-labelledby="other-give">
        <h2 id="other-give" className="mb-2 font-semibold">What would you give Pip?</h2>
        <div className="space-y-2">{OTHER_SOURCES.map((s) => <SourceCard key={s.id} source={s} given={given.includes(s.id as OtherId)} onGive={() => onGive(s.id as OtherId)} onOpen={onOpen} />)}</div>
      </section>
      <section aria-labelledby="other-ask" className="mt-6">
        <h2 id="other-ask" className="mb-2 font-semibold">What would you ask?</h2>
        <div role="group" aria-labelledby="other-ask" className="space-y-2">{OTHER_ASKS.map((a) => <Choice key={a} on={ask === a} onClick={() => onAsk(a)} className="w-full">{OTHER_ASK_TEXT[a]}</Choice>)}</div>
      </section>

      <section ref={result} aria-label="Pip’s answer" className="mt-6 scroll-mt-4">
        {(working || answer) && (
          <Panel data-testid="other-answer" className={cn('relative overflow-hidden', solved && 'border-primary', working && 'reading')}>
            <h2 tabIndex={-1} className="text-sm text-muted-foreground outline-none">{working ? 'Pip is reading…' : 'Pip’s answer'}</h2>
            {answer && <ul className="divide-y divide-border">{answer.claims.map((c, i) => <ClaimItem key={c.id} claim={c} strong={i === 0} onOpen={onOpen} />)}</ul>}
          </Panel>
        )}
        {answer && <p data-testid="other-feedback" className="mt-3 leading-relaxed">{answer.feedback}{!solved && <span className="text-muted-foreground"> Change your choices above and ask again.</span>}</p>}
      </section>
      {solved && (
        <section aria-labelledby="other-check" className="mt-6">
          <h2 id="other-check" className="mb-2 font-semibold">Before you tell the team, what would you check first?</h2>
          <div role="group" aria-labelledby="other-check" className="space-y-2">
            {CHECKS.map((c) => <Choice key={c} on={check === c} onClick={() => onCheck(c)} className="w-full">{OTHER_SOURCES.find((s) => s.id === c)!.name}</Choice>)}
          </div>
          <Reply>{check && CHECK_TEXT[check]}</Reply>
        </section>
      )}
      {answer && <DemoNote />}
    </>
  );
}
