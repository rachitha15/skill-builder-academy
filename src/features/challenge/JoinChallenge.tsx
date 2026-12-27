import type { FormEvent, ReactNode } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { focusRing, primaryButton, secondaryButton } from '@/features/reply-test/components/ui';
import type { Result } from './api';
import { join, send, useBrowserState } from './api';
import type { Source } from './contract';

const PROBLEMS: Record<Exclude<Result, 'ok'>, string> = {
  invalid: 'That email doesn’t look right. Check it and try again.',
  slow_down: 'There have been a lot of signups from your network. Try again in an hour. You can do every challenge without joining.',
  failed: 'That didn’t save, so you haven’t joined yet. Try again, or carry on without joining.',
};
const link = cn('inline-flex min-h-11 min-w-11 items-center rounded text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground', focusRing);

/** The form, then the thank-you. For someone who already joined in this browser, a short note instead. */
export function JoinChallenge({ source, next, onJoined, autoFocus = false }: {
  source: Source;
  /** What to do after joining. */
  next: ReactNode;
  onJoined?: () => void;
  autoFocus?: boolean;
}) {
  const { joined } = useBrowserState();
  // The thank-you is for whoever joined just now, and stays even if the browser refuses cookies.
  const [justJoined, setJustJoined] = useState(false);
  const [left, setLeft] = useState(false);
  if (left) return <p role="status" className="leading-relaxed">Done. The signup from this browser and its answers are deleted. Every challenge is still open to you.</p>;
  if (justJoined) return <Welcome next={next} />;
  if (joined) return <Joined onLeft={() => setLeft(true)} />;
  return <JoinForm source={source} autoFocus={autoFocus} onJoined={() => { setJustJoined(true); onJoined?.(); }} />;
}

function JoinForm({ source, autoFocus, onJoined }: { source: Source; autoFocus: boolean; onJoined: () => void }) {
  const id = useId();
  const email = useRef<HTMLInputElement>(null);
  const [updates, setUpdates] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  useEffect(() => { if (autoFocus) email.current?.focus(); }, [autoFocus]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    const form = new FormData(event.currentTarget);
    const address = String(form.get('email') ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setProblem('invalid');
      email.current?.focus();
      return;
    }
    setSending(true);
    setProblem(null);
    const result = await join({ email: address, updates, source, fax: String(form.get('fax') ?? '') });
    setSending(false);
    if (result === 'ok') return onJoined();
    setProblem(result);
    if (result === 'invalid') email.current?.focus();
  };

  return (
    <form noValidate onSubmit={submit} className="max-w-md">
      <label htmlFor={`${id}-email`} className="block font-semibold">Your email</label>
      <input
        ref={email} id={`${id}-email`} name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} required
        aria-invalid={problem === 'invalid' || undefined} aria-describedby={`${id}-problem ${id}-privacy`}
        className={cn('mt-2 block min-h-12 w-full rounded-md border border-foreground/40 bg-background px-4 text-base text-foreground', problem === 'invalid' && 'border-destructive', focusRing)}
      />
      {/* A trap for bots. Hidden from everyone, including screen readers and the Tab key. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>Fax <input name="fax" type="text" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 py-2 leading-snug">
        <input type="checkbox" checked={updates} onChange={(e) => setUpdates(e.target.checked)} className={cn('h-5 w-5 shrink-0 accent-primary', focusRing)} />
        <span>Email me when there’s a new challenge <span className="text-muted-foreground">(optional)</span></span>
      </label>
      <p id={`${id}-problem`} role="alert" className={cn('leading-relaxed', problem && 'mt-2 border-l-2 border-destructive pl-3')}>{problem && PROBLEMS[problem]}</p>
      <button type="submit" aria-disabled={sending} className={cn(primaryButton, 'mt-3 w-full sm:w-auto', sending && 'opacity-60')}>
        {sending ? 'Joining…' : 'Join the challenge'}
      </button>
      <p id={`${id}-privacy`} className="mt-3 text-pretty text-sm leading-relaxed text-muted-foreground">
        Your email is used to count you once, and to tell you about new challenges only if you tick the box. A cookie remembers that you joined. You can leave here at any time, which deletes your email.
      </p>
    </form>
  );
}

function Welcome({ next }: { next: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <div className="max-w-md">
      <h3 ref={heading} tabIndex={-1} className="text-xl font-bold outline-none">You’re in. Thank you!</h3>
      <p className="mt-2 leading-relaxed">Pip, my AI intern, drafted a four-paragraph welcome. I’ve cut it to this: I’m really glad you’re here.</p>
      <p className="mt-1 text-muted-foreground">Rachitha, and Pip</p>
      <div className="mt-4">{next}</div>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Joined before with this email? You’re still counted once, and your earlier choices haven’t changed.</p>
    </div>
  );
}

function Joined({ onLeft }: { onLeft: () => void }) {
  const [step, setStep] = useState<'idle' | 'asking' | 'leaving' | 'failed'>('idle');
  const leave = async () => {
    setStep('leaving');
    if ((await send({ action: 'leave' })) === 'ok') onLeft();
    else setStep('failed');
  };
  return (
    <div>
      <p className="flex flex-wrap items-center gap-x-4 leading-relaxed">
        <span className="font-semibold">You’ve joined the challenge.</span>
        {step === 'idle' && <button type="button" className={link} onClick={() => setStep('asking')}>Leave</button>}
      </p>
      {step !== 'idle' && (
        <div className="mt-1">
          <p role="status" className="leading-relaxed">
            {step === 'failed' ? 'That didn’t save, so you’re still in. Try again in a minute.' : 'Leave, and delete your email and answers? If you first joined in another browser, leave there too.'}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={secondaryButton} aria-disabled={step === 'leaving'} onClick={() => step !== 'leaving' && void leave()}>{step === 'leaving' ? 'Leaving…' : 'Leave and delete'}</button>
            <button type="button" className={secondaryButton} onClick={() => setStep('idle')}>Stay</button>
          </div>
        </div>
      )}
    </div>
  );
}
