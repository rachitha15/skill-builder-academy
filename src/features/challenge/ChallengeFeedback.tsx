import { useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { focusRing, secondaryButton } from '@/features/reply-test/components/ui';
import type { Result } from './api';
import { send, useBrowserState } from './api';
import type { RealWork, Useful } from './contract';
import { COMMENT_MAX } from './contract';

type Status = 'idle' | 'saving' | Result;
const FAILED: Partial<Record<Status, string>> = {
  slow_down: 'That didn’t save: too many answers from your network. Try again in an hour.',
  invalid: 'That didn’t save. It’s fine to skip this.',
  failed: 'That didn’t save. It’s fine to skip this.',
};
const USEFUL_LABELS: [Useful, string][] = [['yes', 'Yes'], ['somewhat', 'Somewhat'], ['no', 'No']];
const REAL_WORK_LABELS: [RealWork, string][] = [['not_yet', 'Not yet'], ['did_not_help', 'Tried it; it didn’t help'], ['helped', 'Tried it; it helped']];

/** One tap saves. Tapping another option changes the answer. */
function Choices<T extends string>({ question, options, saved, onPick, thanks }: {
  question: string; options: [T, string][]; saved: T | undefined; onPick: (answer: T) => Promise<Result>; thanks: (answer: T) => string;
}) {
  const id = useId();
  const [picked, setPicked] = useState<T | undefined>(saved);
  const [status, setStatus] = useState<Status>('idle');
  const [retrying, setRetrying] = useState(false);
  const latest = useRef(0);
  const group = useRef<HTMLDivElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const pick = async (answer: T, retry = false) => {
    const turn = ++latest.current;
    setRetrying(retry);
    setPicked(answer);
    setStatus('saving');
    const result = await onPick(answer);
    if (turn !== latest.current) return;
    // "Try again" is about to go. Leave the keyboard on the answer it saved.
    if (result === 'ok' && again.current && again.current === document.activeElement) group.current?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
    setStatus(result);
  };
  return (
    <>
      <p id={id} className="font-semibold">{question}</p>
      <div ref={group} role="group" aria-labelledby={id} className="mt-2 flex flex-wrap gap-2">
        {options.map(([answer, label]) => (
          <button key={answer} type="button" aria-pressed={picked === answer} onClick={() => void pick(answer)} className={cn(secondaryButton, picked === answer && 'border-primary bg-primary/15')}>{label}</button>
        ))}
      </div>
      <p role="status" className={cn('leading-relaxed', status !== 'idle' && 'mt-2')}>
        {status === 'saving' ? 'Saving…' : status === 'ok' && picked ? thanks(picked) : FAILED[status]}
        {picked && (FAILED[status] || (retrying && status === 'saving')) && <button ref={again} type="button" aria-disabled={status === 'saving'} onClick={() => status !== 'saving' && void pick(picked, true)} className={cn('ml-2 inline-flex min-h-11 min-w-11 items-center rounded underline underline-offset-4', focusRing)}>Try again</button>}
      </p>
    </>
  );
}

/** "Was this challenge useful?", for everyone who finishes. Optional, and never in the way of the result. */
export function ChallengeFeedback({ challenge, onRate }: { challenge: string; onRate?: (answer: Useful) => void }) {
  const { useful } = useBrowserState();
  const [rated, setRated] = useState<Useful | undefined>(useful[challenge]);
  return (
    <section aria-label="Your feedback">
      <Choices
        question="Was this challenge useful?" options={USEFUL_LABELS} saved={rated} thanks={() => 'Saved. Thank you.'}
        onPick={(answer) => {
          setRated(answer);
          onRate?.(answer);
          return send({ action: 'feedback', challenge, useful: answer });
        }}
      />
      {rated && <Comment challenge={challenge} useful={rated} />}
    </section>
  );
}

function Comment({ challenge, useful }: { challenge: string; useful: Useful }) {
  const id = useId();
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [sent, setSent] = useState(false); // Once one is saved, sending an empty box removes it.
  const comment = text.trim();
  const removing = sent && !comment;
  const save = async () => {
    if (status === 'saving' || (!comment && !sent)) return;
    setStatus('saving');
    const result = await send({ action: 'feedback', challenge, useful, comment });
    setStatus(result);
    if (result === 'ok') setSent(!!comment);
  };
  return (
    <div className="mt-4 max-w-md">
      <label htmlFor={id} className="block">Anything to add? <span className="text-muted-foreground">(optional)</span></label>
      <textarea id={id} rows={3} maxLength={COMMENT_MAX} value={text} aria-describedby={`${id}-note`}
        onChange={(e) => { setText(e.target.value); setStatus('idle'); }}
        className={cn('mt-2 block w-full rounded-md border border-foreground/40 bg-background px-4 py-3 text-base text-foreground', focusRing)} />
      <p id={`${id}-note`} className="mt-1 text-sm leading-relaxed text-muted-foreground">Please leave out names and anything from a real email. A cookie lets you change your answer later.</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void save()} disabled={!comment && !sent && status !== 'ok'} className={secondaryButton}>{status === 'saving' ? 'Saving…' : removing ? 'Remove comment' : 'Send comment'}</button>
        <p role="status">{status === 'ok' ? (sent ? 'Sent. Thank you.' : 'Removed.') : FAILED[status]}</p>
      </div>
    </div>
  );
}

/** For people who joined, once they have finished and come back. Only "it helped" counts towards the 100. */
export function RealWorkFollowUp({ challenge, question }: { challenge: string; question: string }) {
  const { realWork } = useBrowserState();
  return (
    <section aria-label="Real work">
      <Choices
        question={question} options={REAL_WORK_LABELS} saved={realWork[challenge]}
        onPick={(answer) => send({ action: 'real-work', challenge, answer })}
        thanks={(answer) => ({
          not_yet: 'Saved. Come back and tell me when you have.',
          did_not_help: 'Saved. That’s useful to know. Thank you.',
          helped: 'Saved. I’m glad it helped. Thank you!',
        })[answer]}
      />
    </section>
  );
}
