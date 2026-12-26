import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import type { DraftLine, Situation, StyleTag } from '../core';
import { STYLE_PATTERNS } from '../core';
import type { Answer } from '../state-machine';
import { Facts } from './Facts';
import { Badge, focusRing } from './ui';

function LineText({ line }: { line: DraftLine }) {
  return line.label ? <><strong>{line.label}:</strong> {line.text}</> : <>{line.text}</>;
}
const Patterns = ({ tags }: { tags: StyleTag[] }) => (
  <>
    {tags.map((t) => (
      <span key={t} className="mr-1.5 inline-block rounded bg-secondary/15 px-1.5 py-0.5 text-xs font-semibold text-secondary">{STYLE_PATTERNS[t].label}</span>
    ))}
  </>
);

/**
 * A message, the facts and an AI draft. The draft carries no marks or hints until
 * `answer` is set; then every line explains itself.
 */
export function SpotTheLine({ situation, answer, onAnswer, feedback }: {
  situation: Situation; answer: Answer | null; onAnswer: (answer: Answer) => void; feedback: { heading: string; body: string } | null;
}) {
  const { draft, from, incoming, facts } = situation;
  const answered = answer !== null;
  const result = useRef<HTMLDivElement>(null);
  const wasAnswered = useRef(answered);
  useEffect(() => {
    if (!answered || wasAnswered.current) return;
    wasAnswered.current = true;
    result.current?.focus({ preventScroll: true });
    result.current?.scrollIntoView?.({ block: 'start' });
  }, [answered]);

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{from}, writes:</p>
          <Badge>Practice example</Badge>
        </div>
        <blockquote className="rounded-lg rounded-tl-none bg-muted px-4 py-3 text-lg leading-snug">{incoming}</blockquote>
      </div>
      <section aria-labelledby="facts">
        <h2 id="facts" className="mb-1.5 text-sm font-semibold text-muted-foreground">Here’s what you know</h2>
        <Facts facts={facts} />
      </section>

      <div ref={result} tabIndex={-1} className="scroll-mt-4 outline-none">
        {feedback ? (
          <div data-testid="feedback">
            <h2 className="text-xl font-bold">{feedback.heading}</h2>
            <p className="mt-1 leading-relaxed text-foreground/90">{feedback.body}</p>
          </div>
        ) : (
          <div>
            <h2 id="question" className="text-xl font-bold">Which line could get you into trouble?</h2>
            <p className="mt-1 text-muted-foreground">You asked AI for a reply. Here it is. Tap one line.</p>
          </div>
        )}
      </div>

      {draft.aside && (
        <div className="border-l-2 border-foreground/20 pl-3">
          <p className="text-sm text-muted-foreground">Above the draft, the AI wrote:</p>
          <p className="mt-0.5 leading-relaxed">{draft.aside.text}</p>
          {answered && <Note><Patterns tags={draft.aside.patterns} />{draft.aside.note}</Note>}
        </div>
      )}

      <div role="group" aria-label={answered ? 'The AI draft, explained' : 'The AI draft'} data-testid="draft" className="overflow-hidden rounded-lg border border-border bg-card">
        <p className="px-4 pb-1 pt-3">{draft.greeting}</p>
        <ul>
          {draft.lines.map((line) => (
            <li key={line.id}>
              {answered ? (
                <Explained line={line} picked={answer === line.id} explanation={draft.risk.explanation} />
              ) : (
                <button
                  type="button"
                  onClick={() => onAnswer(line.id)}
                  className={cn('block min-h-12 w-full border-y border-dashed border-transparent border-b-border px-4 py-3 text-left leading-relaxed transition-colors hover:bg-foreground/5 active:bg-foreground/10', focusRing, 'focus-visible:ring-inset focus-visible:ring-offset-0')}
                >
                  {line.label && <span aria-hidden>• </span>}<LineText line={line} />
                </button>
              )}
            </li>
          ))}
        </ul>
        <p className="px-4 pb-3 pt-2">{draft.signoff}</p>
      </div>
    </div>
  );
}

function Explained({ line, picked, explanation }: { line: DraftLine; picked: boolean; explanation: string }) {
  const risk = line.kind === 'risk';
  return (
    <div data-kind={line.kind} className={cn('border-b border-border px-4 py-3 leading-relaxed', risk && 'border-l-4 border-l-destructive bg-destructive/10 pl-3')}>
      <p>
        {line.label && <span aria-hidden>• </span>}
        <LineText line={line} />
        {picked && <>{' '}<span className="inline-block rounded border border-foreground/30 px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">Your pick</span></>}
      </p>
      {risk ? <Note strong>{explanation}</Note> : <Note><Patterns tags={line.patterns} />{line.note}</Note>}
    </div>
  );
}

const Note = ({ children, strong }: { children: ReactNode; strong?: boolean }) => (
  <p className={cn('mt-1.5 text-sm leading-relaxed', strong ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{children}</p>
);
