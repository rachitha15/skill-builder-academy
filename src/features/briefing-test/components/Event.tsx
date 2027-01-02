import { useEffect, useRef } from 'react';
import { ArrowRight, Check, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Choice } from '@/features/reply-test/components/Feedback';
import { InternSays } from '@/features/reply-test/components/Intern';
import { Panel, ScreenHeading, focusRing } from '@/features/reply-test/components/ui';
import type { Ask, Claim, Reason } from '../sources';
import { AFTER, ASKS, ASK_TEXT, BEFORE, FIRST_BRIEFING, MESSAGE, NEEDED, REASONS, REASON_TEXT, REVIEW, SECOND_BRIEFING, THIN_ANSWERS, TRACKER } from '../sources';
import type { Given, State } from '../state';
import { Reply } from './Reply';
import { Seats, Stamp } from './Seats';
import { ClaimItem, Evidence, SourceCard, SourceDoc, SourceIcon } from './Sources';
import { useCount } from './motion';

/** On every answer: written by us, and not what a real AI is certain to do. */
export const DemoNote = () => (
  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Practice demo: we wrote Pip’s answers in advance. A real AI can miss an update or count someone twice, which is why you check the sources.</p>
);

export function Setup({ counted, onOpen }: { counted: boolean; onOpen: () => void }) {
  return (
    <>
      <ScreenHeading eyebrow="Challenge #2: The Briefing Test">Your meeting starts in 60 seconds</ScreenHeading>
      <p className="-mt-2 mb-5 text-lg leading-snug">Three updates. One decision. Can Pip get you ready?</p>
      <InternSays pose="helpful">I can read while you find your shoes. Here are the first two updates.</InternSays>
      <section aria-label="The situation" className="mb-5 border-l-2 border-primary pl-4 leading-snug">
        <p>You’re organising a team event. Your manager wants to know:</p>
        <p className="mt-1 text-lg font-semibold">“Are we ready to send the host briefing?”</p>
      </section>
      <div className="space-y-2">{[REVIEW, TRACKER].map((s) => <SourceCard key={s.id} source={s} onOpen={onOpen} />)}</div>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Everything here is made up, and there’s no live AI.{counted && ' We count visits and taps to improve this, without cookies.'}</p>
    </>
  );
}

export function AskPip({ state, onGive, onAsk, onOpen }: { state: State; onGive: (s: Given) => void; onAsk: (a: Ask) => void; onOpen: () => void }) {
  const { given, ask, answered } = state;
  const thin = answered && THIN_ANSWERS[answered];
  const says = given.length === 2 ? 'Got both. What do you need to know?' : given.length === 1 ? 'Got that one. And the other?' : 'Tap each document to hand it to me.';
  return (
    <>
      <InternSays small question={thin ? thin.says : 'What should I do with these?'} pose={thin ? 'confused' : 'helpful'} moment={`${given.length}:${answered}`}>{thin ? thin.missing : says}</InternSays>
      {thin && (
        <Panel aria-label="Pip’s answer" data-testid="thin-answer" className="drop-in mb-6 border-secondary">
          <p className="text-sm text-muted-foreground">Pip’s answer</p>
          <p className="mt-1 text-lg leading-snug">{thin.answer}</p>
        </Panel>
      )}
      <section aria-labelledby="give">
        <h2 id="give" className="mb-2 font-semibold">Give Pip your sources</h2>
        <div className="space-y-2">
          {([['review', REVIEW], ['tracker', TRACKER]] as const).map(([id, source]) => <SourceCard key={id} source={source} given={given.includes(id)} onGive={() => onGive(id)} onOpen={onOpen} />)}
        </div>
      </section>
      <section aria-labelledby="ask" className="mt-6">
        <h2 id="ask" className="mb-2 font-semibold">Say what you need</h2>
        <div role="group" aria-labelledby="ask" className="space-y-2">
          {ASKS.map((a) => <Choice key={a} on={ask === a} onClick={() => onAsk(a)} className="w-full">{ASK_TEXT[a]}</Choice>)}
        </div>
      </section>
      {thin && <DemoNote />}
    </>
  );
}

function Claims({ claims, onOpen }: { claims: Claim[]; onOpen: () => void }) {
  return <ul className="mt-3 divide-y divide-border border-t border-border">{claims.map((c) => <ClaimItem key={c.id} claim={c} strong={c.id === 'verdict'} onOpen={onOpen} />)}</ul>;
}
function CheckFirst({ claim, onOpen }: { claim: Claim; onOpen: () => void }) {
  return (
    <section aria-label="Check before you act" data-testid="check-first" className="mt-4 rounded-lg border border-secondary/60 px-4 pb-1 pt-3">
      <h2 className="text-sm font-semibold text-secondary">For you to check before you act</h2>
      <ul><ClaimItem claim={claim} onOpen={onOpen} /></ul>
    </section>
  );
}

export function Briefing({ onOpen }: { onOpen: () => void }) {
  return (
    <>
      <ScreenHeading>Your briefing</ScreenHeading>
      <InternSays pose="helpful">Not yet! Tap any source below and I’ll show you the exact line.</InternSays>
      <Panel aria-label="Pip’s briefing" data-testid="briefing">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Send the host briefing?</h2>
          <Stamp ready={BEFORE.ready} className="stamp-in" />
        </div>
        <Seats tally={BEFORE} />
        <Claims claims={FIRST_BRIEFING.claims} onOpen={onOpen} />
      </Panel>
      <CheckFirst claim={FIRST_BRIEFING.check} onOpen={onOpen} />
      <DemoNote />
    </>
  );
}

export function NewMessage({ added, onAdd }: { added: boolean; onAdd: () => void }) {
  return (
    <>
      <ScreenHeading eyebrow="Sent 15 minutes before the meeting">Wait, you missed a message</ScreenHeading>
      <Panel aria-label={MESSAGE.name} className="drop-in mb-5 border-secondary px-2 sm:px-3"><SourceDoc source={MESSAGE} /></Panel>
      <InternSays pose={added ? 'helpful' : 'confused'} moment={String(added)}>{added ? 'Got it. I still have everything else.' : 'That’s the group I asked you to check! Do we have to start again?'}</InternSays>
      <section aria-labelledby="kept">
        <h2 id="kept" className="mb-2 font-semibold">What Pip already has</h2>
        <ul className="divide-y divide-border rounded-lg border border-border">
          <Kept>What you asked for</Kept>
          <Kept>{`Your rule: at least ${NEEDED} confirmed`}</Kept>
          <Kept>{`${REVIEW.name} and ${TRACKER.name}`}</Kept>
        </ul>
        <button
          type="button" onClick={onAdd} aria-pressed={added}
          className={cn('mt-2 flex min-h-14 w-full items-center gap-3 rounded-lg border-2 px-4 py-3 text-left font-semibold transition-colors', added ? 'drop-in border-primary bg-primary/15' : 'border-dashed border-primary hover:bg-primary/10', focusRing)}
        >
          {added ? <SourceIcon source={MESSAGE} /> : <Plus aria-hidden className="h-5 w-5 shrink-0 text-primary" />}
          <span className="min-w-0 flex-1">{added ? 'New message added' : 'Add the new message'}</span>
          {added && <Check aria-hidden className="h-5 w-5 shrink-0 text-primary" />}
        </button>
      </section>
    </>
  );
}
const Kept = ({ children }: { children: string }) => (
  <li className="flex gap-3 px-4 py-2 leading-snug"><Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{children}</li>
);

export function Updated({ reason, fresh, onReason, onOpen }: { reason: Reason | null; /** Pip has just done it, so show it happening. */ fresh: boolean; onReason: (r: Reason) => void; onOpen: () => void }) {
  const confirmed = useCount(BEFORE.confirmed, AFTER.confirmed, fresh);
  const picked = reason && REASON_TEXT[reason];
  // On the smallest phones the seats that change start behind the action bar. Waits for the new screen to scroll to its top.
  const seats = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!fresh) return;
    const timer = setTimeout(() => seats.current?.scrollIntoView?.({ block: 'nearest' }), 50);
    return () => clearTimeout(timer);
  }, [fresh]);
  return (
    <>
      <ScreenHeading>Your briefing, updated</ScreenHeading>
      <InternSays pose="helpful" small cheer={fresh}>Same request, same rule, same two sources. I only read one new message.</InternSays>
      <Panel aria-label="Pip’s updated briefing" data-testid="briefing" className="border-primary">
        <h2 className="sr-only">Before and after</h2>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="font-display text-4xl font-bold tabular-nums">
            <span className="sr-only">{`Confirmed: ${BEFORE.confirmed} before, ${AFTER.confirmed} now.`}</span>
            <span aria-hidden className="flex flex-wrap items-center gap-2"><span className="text-2xl text-muted-foreground">{BEFORE.confirmed}</span><ArrowRight className="h-5 w-5 text-muted-foreground" /><span data-testid="count" className="text-primary">{confirmed}</span></span>
          </p>
          <p>
            <span className="sr-only">Wait before, Ready now.</span>
            <span aria-hidden className="flex flex-wrap items-center gap-2"><Stamp ready={false} className="text-sm opacity-60" /><ArrowRight className="h-5 w-5 text-muted-foreground" /><Stamp ready className={cn(fresh && 'stamp-in stamp-late')} /></span>
          </p>
        </div>
        <div ref={seats} className="scroll-mb-28"><Seats tally={AFTER} moved={BEFORE.held} animate={fresh} /></div>
        <Claims claims={SECOND_BRIEFING.claims} onOpen={onOpen} />
      </Panel>
      <section aria-labelledby="why" className="mt-7">
        <h2 id="why" className="text-xl font-bold leading-snug">Your manager asks: “You said wait. What changed?”</h2>
        <div role="group" aria-labelledby="why" className="mt-3 space-y-2">
          {REASONS.map((r) => <Choice key={r} on={reason === r} onClick={() => onReason(r)} className="w-full">{REASON_TEXT[r].label}</Choice>)}
        </div>
        <Reply>{picked?.reply}</Reply>
        {picked && <Evidence key={reason} refs={picked.refs} onOpen={onOpen} startOpen />}
      </section>
      {picked && <CheckFirst claim={SECOND_BRIEFING.check} onOpen={onOpen} />}
      <DemoNote />
    </>
  );
}
