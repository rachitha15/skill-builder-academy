import type { FormEvent, ReactNode } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { cn } from '@/lib/utils';
import { focusRing, primaryButton, secondaryButton } from '@/features/reply-test/components/ui';
import type { Result } from './api';
import { join, lastJoinFailed, send, useBrowserState } from './api';
import { countStep } from './counts';
import type { Source } from './contract';

const PROBLEMS: Record<Exclude<Result, 'ok'>, string> = {
  invalid: 'That email doesn’t look right. Check it and try again.',
  slow_down: 'There have been a lot of signups from your network. Try again in an hour. You can do every challenge without joining.',
  failed: 'I couldn’t confirm that you’ve joined. Try again with the same email: you’ll only be counted once. Or carry on without joining.',
};
const link = cn('inline-flex min-h-11 min-w-11 items-center rounded text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground', focusRing);

/**
 * Where the reader is when a slow reply arrives. Someone still here is taken to the result. Someone who has
 * scrolled away isn't pulled back, and someone typing elsewhere keeps the cursor and hears it announced.
 */
type Place = 'here' | 'scrolled_away' | 'elsewhere';
function placeOf(element: HTMLElement | null): Place {
  const active = document.activeElement;
  if (!element || (active && active !== document.body && !element.contains(active))) return 'elsewhere';
  const { top, bottom } = element.getBoundingClientRect();
  return bottom < 0 || top > window.innerHeight ? 'scrolled_away' : 'here';
}
function useArrival<T extends HTMLElement>(place: Place) {
  const target = useRef<T>(null);
  useEffect(() => { if (place !== 'elsewhere') target.current?.focus({ preventScroll: place === 'scrolled_away' }); }, [place]);
  return target;
}

/** The form, then the thank-you. For someone who already joined in this browser, a short note instead. */
export function JoinChallenge({ source, next, onJoined, onLeft, autoFocus = false }: {
  source: Source;
  /** What to do after joining. */
  next: ReactNode;
  onJoined?: () => void;
  onLeft?: () => void;
  autoFocus?: boolean;
}) {
  const { joined } = useBrowserState();
  // Cookies decide only where this starts, so the thank-you stays even if the browser refuses them.
  const [view, setView] = useState<'form' | 'welcome' | 'joined' | 'left'>(joined ? 'joined' : 'form');
  const [place, setPlace] = useState<Place>('here');
  const go = (to: 'welcome' | 'left', from: Place) => {
    setView(to);
    setPlace(from);
    (to === 'left' ? onLeft : onJoined)?.();
  };
  return (
    <>
      <p role="status" className="sr-only">{place === 'elsewhere' && (view === 'welcome' ? 'You’re in. Thank you!' : view === 'left' && 'Done. You’ve left the challenge.')}</p>
      {view === 'form' && <JoinForm source={source} autoFocus={autoFocus} onJoined={(from) => go('welcome', from)} />}
      {view === 'welcome' && <Welcome next={next} place={place} />}
      {view === 'joined' && <Joined onLeft={(from) => go('left', from)} />}
      {view === 'left' && <Left place={place} />}
    </>
  );
}

function JoinForm({ source, autoFocus, onJoined }: { source: Source; autoFocus: boolean; onJoined: (from: Place) => void }) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const email = useRef<HTMLInputElement>(null);
  const [updates, setUpdates] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(() => (lastJoinFailed() ? 'failed' : null)); // It may have failed on an earlier screen, after they moved on.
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
    if (result === 'ok') {
      countStep('joined');
      return onJoined(placeOf(formRef.current));
    }
    setSending(false);
    setProblem(result);
    if (result === 'invalid' && placeOf(formRef.current) === 'here') email.current?.focus();
  };

  return (
    <form ref={formRef} noValidate onSubmit={submit} className="max-w-md">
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

function Welcome({ next, place }: { next: ReactNode; place: Place }) {
  const heading = useArrival<HTMLHeadingElement>(place);
  return (
    <div className="max-w-md">
      <h3 ref={heading} tabIndex={-1} className="text-xl font-bold outline-none">You’re in. Thank you!</h3>
      <p className="mt-2 leading-relaxed">Pip, my AI intern, drafted a four-paragraph welcome. I’ve cut it to this: I’m really glad you’re here.</p>
      <p className="mt-1 text-muted-foreground">Rachitha, and Pip</p>
      <p className="mt-3 leading-relaxed">New challenges will appear at untutorial.in.</p>
      <div className="mt-4">{next}</div>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Joined before with this email? You’re still counted once, and your earlier choices haven’t changed.</p>
    </div>
  );
}

function Left({ place }: { place: Place }) {
  const message = useArrival<HTMLParagraphElement>(place);
  return <p ref={message} tabIndex={-1} className="leading-relaxed outline-none">Done. Everything sent from this browser is deleted, including the signup if you joined here. Every challenge is still open to you.</p>;
}

function Joined({ onLeft }: { onLeft: (from: Place) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const leaveLink = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState<'idle' | 'asking' | 'leaving' | 'failed'>('idle');
  const leave = async () => {
    setStep('leaving');
    if ((await send({ action: 'leave' })) === 'ok') onLeft(placeOf(box.current));
    else setStep('failed');
  };
  const show = (next: 'idle' | 'asking') => {
    flushSync(() => setStep(next)); // The button just pressed is about to go, so move focus to what replaces it.
    (next === 'asking' ? question : leaveLink).current?.focus();
  };
  return (
    <div ref={box}>
      <p className="flex flex-wrap items-center gap-x-4 leading-relaxed">
        <span className="font-semibold">You’ve joined the challenge.</span>
        {step === 'idle' && <button ref={leaveLink} type="button" className={link} onClick={() => show('asking')}>Leave</button>}
      </p>
      {step !== 'idle' && (
        <div className="mt-1">
          <p ref={question} tabIndex={-1} role="status" className="leading-relaxed outline-none">
            {step === 'failed' ? 'I couldn’t confirm that. Try again in a minute.' : 'Leave, and delete your email and answers? If you first joined in another browser, leave there too.'}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={secondaryButton} aria-disabled={step === 'leaving'} onClick={() => step !== 'leaving' && void leave()}>{step === 'leaving' ? 'Leaving…' : 'Leave and delete'}</button>
            <button type="button" className={secondaryButton} onClick={() => show('idle')}>Stay</button>
          </div>
        </div>
      )}
    </div>
  );
}
