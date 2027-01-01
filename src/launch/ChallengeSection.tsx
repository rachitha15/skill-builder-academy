import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router-dom';
import { getCounts, useBrowserState } from '@/features/challenge/api';
import { RealWorkFollowUp } from '@/features/challenge/ChallengeFeedback';
import { CHALLENGES, START_DATE } from '@/features/challenge/config';
import type { PublicCounts } from '@/features/challenge/contract';
import { GOAL } from '@/features/challenge/contract';
import { countStep, withSource } from '@/features/challenge/counts';
import { JoinChallenge } from '@/features/challenge/JoinChallenge';
import { challengeDay } from '@/features/challenge/start-date';
import { focusRing, primaryButton } from '@/features/reply-test/components/ui';
import { cn } from '@/lib/utils';
import hero from './intern-hero.webp';

const latest = CHALLENGES[CHALLENGES.length - 1];

/** The top of the homepage. Joining comes first; trying without joining stays one tap away. */
export function ChallengeHero() {
  const { joined, done } = useBrowserState();
  const [view, setView] = useState<'form' | 'joined' | 'welcome' | 'left'>(joined ? 'joined' : 'form');
  useEffect(() => {
    // Vercel's script is added just after this page appears.
    const timer = setTimeout(() => countStep('visit'));
    return () => clearTimeout(timer);
  }, []);
  const day = challengeDay(START_DATE);
  const start = (
    <Link to={withSource(latest.path)} className={cn(primaryButton, 'w-full px-8 text-lg sm:w-auto')}>
      Start Challenge #{latest.number} <ArrowRight aria-hidden className="h-5 w-5 shrink-0" />
    </Link>
  );
  return (
    <div className="grid items-center gap-10 md:grid-cols-[1.15fr_1fr] md:gap-16">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        {day && <p className="mb-2 font-semibold text-primary">{day}</p>}
        <h1 className="text-balance text-[min(2.25rem,15vw)] font-bold leading-[1.1] tracking-tight sm:text-5xl">Join my <span className="whitespace-nowrap">90-day</span> AI challenge</h1>
        <p className="mt-4 max-w-prose text-pretty text-lg leading-relaxed text-muted-foreground">
          I’m Rachitha, and I’m helping 100 working professionals get better at AI. You get short challenges to do, not videos to watch. The first takes about a minute, and it’s all free.
        </p>
        <div className="mt-6">
          <JoinChallenge source="homepage" next={start} onJoined={() => setView('welcome')} onLeft={() => setView('left')} />
        </div>
        {view === 'joined' && <div className="mt-4">{start}</div>}
        {(view === 'form' || view === 'left') && (
          <Link to={withSource(latest.path)} className={cn('mt-3 inline-flex min-h-11 items-center rounded text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground', focusRing)}>
            Or try Challenge #{latest.number} without joining
          </Link>
        )}
        {joined && CHALLENGES.filter((c) => done.includes(c.id)).map((c) => <div key={c.id} className="mt-8"><p className="text-sm text-muted-foreground">Challenge #{c.number}: {c.title}</p><RealWorkFollowUp challenge={c.id} question={c.question} /></div>)}
      </div>

      <figure className="flex min-w-0 flex-wrap items-center justify-center gap-3">
        <img src={hero} width={489} height={560} alt="A small orange robot in a shirt and tie, proudly holding up a very long email." className="h-48 w-auto shrink-0 sm:h-72" />
        <figcaption className="relative min-w-0 max-w-48 flex-1 basis-24 rounded-lg border border-foreground/20 bg-card px-4 py-3 leading-snug [overflow-wrap:anywhere]">
          <span aria-hidden className="absolute -left-[7px] top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-b border-l border-foreground/20 bg-card" />
          “I’m Pip, the AI intern. I hope this email finds you well!”
        </figcaption>
      </figure>
    </div>
  );
}

export function ChallengeProgress() {
  return (
    <section aria-labelledby="progress" className="mt-16 border-y border-border py-10 [overflow-wrap:anywhere] sm:mt-24 sm:py-12">
      <div className="grid gap-8 md:grid-cols-[1.15fr_1fr] md:gap-16">
        <div className="min-w-0">
          <h2 id="progress" className="text-balance text-2xl font-bold">90 days. 100 professionals. 7 hours a week.</h2>
          <p className="mt-4 max-w-prose text-pretty leading-relaxed text-muted-foreground">
            The seven hours are mine: that’s about how long I spend each week building the challenges. I’m counting people who say one helped with their real work, and sharing the number as it is.
          </p>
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
