import type { ReactNode, RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { copyText } from '../clipboard';

export const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
export const primaryButton = cn(
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-transparent bg-primary px-5 py-3 text-center text-base font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60',
  focusRing,
);
export const secondaryButton = cn(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-foreground/25 px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-foreground/50 disabled:cursor-not-allowed disabled:opacity-60',
  focusRing,
);

export function ScreenHeading({ children, eyebrow }: { children: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="mb-4 sm:mb-6">
      {eyebrow && <p className="mb-2 text-sm font-semibold text-primary">{eyebrow}</p>}
      <h1 tabIndex={-1} data-screen-heading className="text-balance break-words text-2xl font-bold leading-tight tracking-tight outline-none sm:text-3xl">
        {children}
      </h1>
    </header>
  );
}

export function Panel({ className, children, ...rest }: React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn('rounded-lg border border-border bg-card p-4 sm:p-5', className)} {...rest}>
      {children}
    </section>
  );
}

export function CopyButton({ text, target, label, onCopied, className, quiet = false }: {
  text: string; target: RefObject<HTMLElement>; label: string; onCopied?: () => void; className?: string;
  /** Once it's done its job, step back and let another button lead. */
  quiet?: boolean;
}) {
  const [result, setResult] = useState<'copied' | 'selected' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const status = useRef<HTMLParagraphElement>(null);
  // In landscape the bar isn't sticky, so this message can appear below the screen.
  useEffect(() => {
    if (result === 'selected') status.current?.scrollIntoView?.({ block: 'nearest' });
  }, [result]);
  const copy = async () => {
    const outcome = await copyText(text, target.current);
    setResult(outcome);
    if (outcome === 'copied') onCopied?.();
    clearTimeout(timer.current);
    if (outcome === 'copied') timer.current = setTimeout(() => setResult(null), 4_000);
  };
  const Icon = result === 'copied' ? Check : Copy;
  return (
    <div className={className}>
      <button type="button" onClick={copy} aria-label={quiet && result !== 'copied' ? label : undefined} className={cn(quiet ? cn(secondaryButton, 'min-h-12 text-base') : primaryButton, 'w-full')}>
        <Icon aria-hidden className="h-5 w-5 shrink-0" />
        {result === 'copied' ? 'Copied' : quiet ? 'Copy' : label}
      </button>
      <p ref={status} role="status" className={cn('text-sm text-muted-foreground', result === 'selected' ? 'mt-2' : 'sr-only')}>
        {result === 'copied' && 'Copied to your clipboard.'}
        {result === 'selected' && 'Your browser blocked copying. The text is selected, so press and hold it (or press Ctrl or Cmd + C) to copy.'}
      </p>
    </div>
  );
}

export function Disclosure({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="group rounded-lg border border-border">
      <summary className={cn('flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden', focusRing)}>
        {summary}
        <span aria-hidden className="text-xl leading-none text-muted-foreground transition-transform group-open:rotate-45 motion-reduce:transition-none">+</span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}
