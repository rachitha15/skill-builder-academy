import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { cn } from '@/lib/utils';
import confused from '../assets/intern-confused.webp';
import confusedStill from '../assets/intern-confused-still.webp';
import helpful from '../assets/intern-helpful.webp';
import helpfulStill from '../assets/intern-helpful-still.webp';
import proud from '../assets/intern-proud.webp';
import proudStill from '../assets/intern-proud-still.webp';
import './intern.css';

export type Pose = 'proud' | 'confused' | 'helpful';
const POSES: Record<Pose, { moving: string; still: string; width: number; alt: string }> = {
  proud: { moving: proud, still: proudStill, width: 196, alt: 'Your AI intern, a small orange robot in a shirt and tie, proudly holding up a very long email.' },
  confused: { moving: confused, still: confusedStill, width: 144, alt: 'Your AI intern scratching its head, with a question mark above it.' },
  helpful: { moving: helpful, still: helpfulStill, width: 144, alt: 'Your AI intern smiling, with one finger up and a ticked-off list.' },
};
const HEIGHT = 224;
const SPARKS = [-75, -45, -15, 15, 45, 75];

/**
 * The robot from the reel. Each clip is a silent picture that plays once, so there is no
 * player, sound or autoplay rule to get in the way. Reduced motion gets the still frame.
 */
export function Intern({ pose, cheer, className }: { pose: Pose; cheer?: boolean; className?: string }) {
  const { moving, still, width, alt } = POSES[pose];
  return (
    <span className={cn('relative inline-block h-[112px] shrink-0', className)} style={{ aspectRatio: `${width} / ${HEIGHT}` }}>
      {cheer && SPARKS.map((turn, i) => (
        <span key={turn} aria-hidden className={cn('intern-spark pointer-events-none absolute left-1/2 top-1/3 -ml-1 h-2 w-2 rounded-full', i % 2 ? 'bg-secondary' : 'bg-primary')} style={{ '--turn': `${turn}deg` } as React.CSSProperties} />
      ))}
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
        <img src={moving} alt={alt} width={width} height={HEIGHT} decoding="async" className={cn('relative h-full w-full', cheer ? 'intern-cheer' : 'intern-nod')} />
      </picture>
    </span>
  );
}

/** Fetches the other two poses once the first screen has loaded, so they are there when the learner arrives. */
export function usePreloadedPoses(): void {
  useEffect(() => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const load = () => [POSES.confused, POSES.helpful].forEach((p) => { new Image().src = still ? p.still : p.moving; });
    if (document.readyState === 'complete') {
      const timer = setTimeout(load, 800);
      return () => clearTimeout(timer);
    }
    window.addEventListener('load', load, { once: true });
    return () => window.removeEventListener('load', load);
  }, []);
}

/** The robot beside what it says. With a `question`, that is the screen's heading and what follows is announced as it changes. */
export function InternSays({ pose, cheer, question, small, moment, children }: { pose: Pose; cheer?: boolean; question?: string; small?: boolean; /** A new value makes the robot nod again. */ moment?: string; children: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-4">
      <Intern key={`${pose}:${moment ?? ''}`} pose={pose} cheer={cheer} className={cn(small && 'h-[96px] sm:h-[112px]')} />
      <div className="relative min-w-0 flex-1 basis-36 rounded-lg border border-foreground/20 bg-card px-3.5 py-3 leading-snug [overflow-wrap:anywhere]">
        <span aria-hidden className="absolute -left-[7px] top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-b border-l border-foreground/20 bg-card" />
        {question && (
          <h1 tabIndex={-1} data-screen-heading className="mb-1.5 text-balance text-xl font-bold leading-tight tracking-tight outline-none sm:text-2xl">{question}</h1>
        )}
        <div role={question ? 'status' : undefined}>{children}</div>
      </div>
    </div>
  );
}
