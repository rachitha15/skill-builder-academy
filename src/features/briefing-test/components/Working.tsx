import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { InternSays } from '@/features/reply-test/components/Intern';
import { prefersStill } from './motion';

/** Long enough to read each line, short enough not to drag. */
export const WORK_STEP_MS = 620;

/** Pip reading, one line at a time. With reduced motion it's skipped. Leaving the screen cancels it. */
export function Working({ says, steps, onDone }: { says: string; steps: string[]; onDone: () => void }) {
  const [done, setDone] = useState(0);
  const finish = useRef(onDone);
  finish.current = onDone;
  const count = steps.length;
  // Before the browser paints, so there's no flash of a list that isn't going to move.
  useLayoutEffect(() => { if (prefersStill()) finish.current(); }, []);
  useEffect(() => {
    if (prefersStill()) return;
    const timer = setTimeout(() => (done === count ? finish.current() : setDone(done + 1)), done === count ? 350 : WORK_STEP_MS);
    return () => clearTimeout(timer);
  }, [count, done]);
  return (
    <div>
      <div className="pip-busy"><InternSays pose="helpful">{says}</InternSays></div>
      <p role="status" className="sr-only">Pip is working.</p>
      <ol aria-hidden className="space-y-2">
        {steps.map((step, i) => (
          <li key={step} className={cn('relative flex min-h-12 items-center gap-3 overflow-hidden rounded-md border px-4 py-2 transition-colors', i < done ? 'border-primary' : i === done ? 'reading border-foreground/40' : 'border-border text-muted-foreground')}>
            <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', i < done ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground')}>{i < done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
            {step}
          </li>
        ))}
      </ol>
    </div>
  );
}
