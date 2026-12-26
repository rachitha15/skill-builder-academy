import type { ReactNode, RefObject } from 'react';
import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from 'react';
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

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border border-foreground/20 px-2.5 py-1 text-xs font-medium text-muted-foreground', className)}>
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-secondary" />
      {children}
    </span>
  );
}

/** Native radio button drawn as a card: arrow keys and screen readers work as usual. */
export function ChoiceCard({ name, value, checked, onChange, label, detail, compact, disabled }: {
  name: string; value: string; checked: boolean; onChange: () => void; label: string; detail?: string; compact?: boolean; disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        'relative flex min-h-11 cursor-pointer items-start gap-3 rounded-md border bg-card transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-transparent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background',
        compact ? 'items-center px-3 py-2.5' : 'px-4 py-3',
        checked ? 'border-primary bg-primary/10 forced-colors:border-[Highlight]' : 'border-foreground/20 hover:border-foreground/40',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} disabled={disabled} className="absolute inset-0 m-0 h-full w-full cursor-[inherit] scroll-mb-32 opacity-0" />
      <span aria-hidden className={cn(compact ? '' : 'mt-0.5', 'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', checked ? 'border-primary' : 'border-muted-foreground')}>
        {checked && <span className="h-2.5 w-2.5 rounded-full bg-primary forced-color-adjust-none forced-colors:bg-[Highlight]" />}
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <span className="block font-semibold leading-snug text-foreground">{label}</span>
        {detail && <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{detail}</span>}
      </span>
    </label>
  );
}

export function CopyButton({ text, target, label, onCopied, primary, className }: {
  text: string; target: RefObject<HTMLElement>; label: string; onCopied?: () => void; primary?: boolean; className?: string;
}) {
  const [result, setResult] = useState<'copied' | 'selected' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const status = useRef<HTMLParagraphElement>(null);
  // Opening a closed panel to select its text can push this message off the screen.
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
      <button type="button" onClick={copy} className={cn(primary ? primaryButton : secondaryButton, 'w-full')}>
        <Icon aria-hidden className={primary ? 'h-5 w-5 shrink-0' : 'h-4 w-4 shrink-0'} />
        {result === 'copied' ? 'Copied' : label}
      </button>
      <p ref={status} role="status" className={cn('text-sm text-muted-foreground', !primary && 'scroll-mb-32', result === 'selected' ? 'mt-2' : 'sr-only')}>
        {result === 'copied' && 'Copied to your clipboard.'}
        {result === 'selected' && 'Your browser blocked copying. The text is selected, so press and hold it (or press Ctrl or Cmd + C) to copy.'}
      </p>
    </div>
  );
}

/** A text box as tall as its text, so nothing hides inside a second scroll area. */
export const EditableText = forwardRef<HTMLTextAreaElement, { value: string; onChange: (value: string) => void; label: string; hint?: string; id: string; reset?: { label: string; note?: string; onReset: () => void } | null }>(
  function EditableText({ value, onChange, label, hint, id, reset }, ref) {
    const name = useRef<HTMLLabelElement>(null);
    const box = useRef<HTMLTextAreaElement | null>(null);
    useLayoutEffect(() => {
      const fit = () => {
        const el = box.current;
        if (!el) return;
        // Measuring shrinks the page for a moment, which can move the scroll position.
        const { scrollY } = window;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight + 2}px`;
        if (window.scrollY !== scrollY) window.scrollTo(0, scrollY);
      };
      fit();
      window.addEventListener('resize', fit);
      return () => window.removeEventListener('resize', fit);
    }, [value]);
    return (
      <div>
        <label ref={name} htmlFor={id} tabIndex={-1} className="mb-1.5 flex outline-none flex-wrap items-baseline justify-between gap-x-3 font-semibold">
          {label} {hint && <span className="text-sm font-normal text-muted-foreground">{hint}</span>}
        </label>
        <textarea
          id={id}
          ref={(el) => {
            box.current = el;
            if (typeof ref === 'function') ref(el);
            else if (ref) ref.current = el;
          }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          className={cn('block w-full resize-none overflow-hidden rounded-lg border border-foreground/25 bg-card p-4 text-base leading-relaxed text-foreground', focusRing)}
        />
        {reset && (
          <p className="mt-1 text-sm text-muted-foreground">
            {reset.note}{' '}
            <button
              type="button"
              onClick={() => {
                reset.onReset();
                // This button is about to go, so keep the keyboard's place without opening a phone's.
                name.current?.focus({ preventScroll: true });
              }}
              className={cn('inline-flex min-h-11 items-center rounded underline underline-offset-4', focusRing)}
            >
              {reset.label}
            </button>
          </p>
        )}
      </div>
    );
  },
);

export function Disclosure({ summary, children, onOpen }: { summary: ReactNode; children: ReactNode; onOpen?: () => void }) {
  return (
    <details className="group rounded-lg border border-border" onToggle={(e) => e.currentTarget.open && onOpen?.()}>
      <summary className={cn('flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden', focusRing)}>
        {summary}
        <span aria-hidden className="text-xl leading-none text-muted-foreground transition-transform group-open:rotate-45 motion-reduce:transition-none">+</span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}
