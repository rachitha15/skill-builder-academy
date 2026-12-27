import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router-dom';
import { getCounts, useBrowserState } from '@/features/challenge/api';
import { RealWorkFollowUp } from '@/features/challenge/ChallengeFeedback';
import { CHALLENGES, START_DATE } from '@/features/challenge/config';
import type { PublicCounts } from '@/features/challenge/contract';
import { GOAL } from '@/features/challenge/contract';
import { JoinChallenge } from '@/features/challenge/JoinChallenge';
import { challengeDay } from '@/features/challenge/start-date';
import { focusRing, secondaryButton } from '@/features/reply-test/components/ui';
import { cn } from '@/lib/utils';

const latest = CHALLENGES[CHALLENGES.length - 1];

export function ChallengeSection() {
  const { joined, done } = useBrowserState();
  const [open, setOpen] = useState(false);
  const [wasJoined] = useState(joined); // Keeps the last word on screen for someone who leaves.
  const [justJoined, setJustJoined] = useState(false); // The thank-you has its own link.
  const asked = open || joined || wasJoined;
  const day = challengeDay(START_DATE);
  const tryIt = (
    <Link to={latest.path} className={cn(secondaryButton, 'min-h-12 px-5 text-base')}>
      Try Challenge #{latest.number} <ArrowRight aria-hidden className="h-4 w-4 shrink-0" />
    </Link>
  );
  return (
    <section aria-labelledby="challenge" className="mt-16 border-y border-border py-10 [overflow-wrap:anywhere] sm:mt-24 sm:py-12">
      <div className="grid gap-10 md:grid-cols-[1.15fr_1fr] md:gap-16">
        <div className="min-w-0">
          {day && <p className="mb-2 font-semibold text-primary">{day}</p>}
          <h2 id="challenge" className="text-balance text-2xl font-bold">90 days. 100 professionals. 7 hours a week.</h2>
          <p className="mt-4 max-w-prose text-pretty leading-relaxed text-muted-foreground">
            I’m Rachitha. I’ve challenged myself to help 100 working professionals get better at AI in 90 days. I spend about seven hours a week building short challenges you do, not watch. Pip, my AI intern, stars in the first one.
          </p>
          <div className={cn('flex flex-wrap gap-3', !justJoined && 'mt-6')}>
            {!justJoined && tryIt}
            {!asked && <button type="button" onClick={() => setOpen(true)} className={cn(secondaryButton, 'min-h-12 px-5 text-base')}>Join the challenge</button>}
          </div>
          {!asked && <p className="mt-3 text-sm text-muted-foreground">Joining is optional. Every challenge is free and open without it.</p>}
          {asked && <div className="mt-8"><JoinChallenge source="homepage" next={tryIt} onJoined={() => setJustJoined(true)} autoFocus={open && !joined} /></div>}
          {joined && CHALLENGES.filter((c) => done.includes(c.id)).map((c) => <div key={c.id} className="mt-6"><p className="text-sm text-muted-foreground">Challenge #{c.number}: {c.title}</p><RealWorkFollowUp challenge={c.id} question={c.question} /></div>)}
        </div>
        <Progress />
      </div>
    </section>
  );
}

function Progress() {
  const [counts, setCounts] = useState<PublicCounts | null | 'loading'>('loading');
  const [retrying, setRetrying] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const goal = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let current = true;
    void getCounts().then((c) => { if (current) setCounts(c); });
    return () => { current = false; };
  }, []);
  const retry = async () => {
    if (retrying) return;
    setRetrying(true);
    const next = await getCounts();
    const focused = !!button.current && button.current === document.activeElement;
    flushSync(() => { setRetrying(false); setCounts(next); });
    if (next && focused) goal.current?.focus(); // The button is gone, so leave the keyboard on the numbers.
  };

  if (counts === null) {
    return (
      <div role="status" className="min-w-0 self-center leading-relaxed text-muted-foreground">
        <p>The live progress numbers aren’t available right now.</p>
        <button ref={button} type="button" aria-disabled={retrying} onClick={() => void retry()} className={cn('inline-flex min-h-11 items-center rounded underline underline-offset-4 hover:text-foreground', focusRing)}>{retrying ? 'Trying…' : 'Try again'}</button>
      </div>
    );
  }
  const show = (n: keyof PublicCounts) => (counts === 'loading' ? '–' : counts[n].toLocaleString('en-IN'));
  const helped = counts === 'loading' ? 0 : counts.helped;
  return (
    <div className="min-w-0 self-center" aria-busy={counts === 'loading'} data-testid="progress">
      <p ref={goal} id="goal" tabIndex={-1} className="leading-relaxed outline-none"><strong className="mr-1 font-display text-2xl text-primary">{show('helped')}</strong> of {GOAL} people say a challenge helped with their real work</p>
      <div role="progressbar" aria-labelledby="goal" aria-valuemin={0} aria-valuemax={GOAL} aria-valuenow={counts === 'loading' ? undefined : Math.min(GOAL, helped)} className="mt-3 h-2 overflow-hidden rounded-full bg-muted forced-color-adjust-none">
        <div className="h-full rounded-full bg-primary forced-colors:bg-[Highlight]" style={{ width: `${Math.min(100, (helped / GOAL) * 100)}%` }} />
      </div>
      <dl className="mt-6 divide-y divide-border border-t border-border">
        {([['Professionals joined', 'joined'], ['Challenges released', 'challenges']] as const).map(([label, key]) => (
          <div key={key} className="flex items-baseline justify-between gap-4 py-3"><dt>{label}</dt><dd className="font-display text-lg font-bold tabular-nums">{show(key)}</dd></div>
        ))}
      </dl>
      <p className="mt-3 text-pretty text-sm leading-relaxed text-muted-foreground">Joining doesn’t move the bar. It counts only people who joined, tried a challenge on real work, and told me it helped. Each person counts once.</p>
    </div>
  );
}
