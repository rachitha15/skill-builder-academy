import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { Piece, Task } from '../core';
import { wordCount } from '../core';

/** The underline carries it: the tint alone is too faint on a dim screen. */
export const highlight = 'rounded-sm bg-primary/20 text-foreground underline decoration-primary decoration-2 underline-offset-4';

/** Who it's for, and everything the learner knows. */
export function Situation({ task, title }: { task: Task; title: string }) {
  return (
    <section aria-label={title} className="mb-5 border-l-2 border-primary pl-4 text-[0.9375rem] leading-snug">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-foreground/85">{task.situation}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-foreground/85">
        {task.facts.map((fact) => <li key={fact}>{fact}</li>)}
      </ul>
    </section>
  );
}

export function EmailDraft({ title, text, before, pieces, children, className, testId }: {
  title: ReactNode; text: string; /** Word count of the draft this replaces. */ before?: number; /** The same text, split to show what changed. */ pieces?: Piece[]; children?: ReactNode; className?: string; testId: string;
}) {
  return (
    <article className={cn('min-w-0 rounded-lg border border-border bg-card p-4', className)}>
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 border-b border-border pb-2">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{wordCount(text)} words{before !== undefined && `, was ${before}`}</p>
      </header>
      {children}
      {/* The key replays the short fade each time the text changes. */}
      <div key={text} data-testid={testId} className="draft-refresh whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">
        {pieces
          ? pieces.map((p, i) => (p.changed ? <mark key={i} className={highlight}>{p.text}</mark> : <span key={i}>{p.text}</span>))
          : text}
      </div>
    </article>
  );
}
