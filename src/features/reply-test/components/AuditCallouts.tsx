import { useRef } from 'react';
import { cn } from '@/lib/utils';
import type { AuditItem } from '../core';
import { STYLE_PATTERNS, STYLE_TAGS, groupAudit, isSubstanceTag, tagLabel } from '../core';
import { DraftText } from './DraftText';
import { focusRing, secondaryButton } from './ui';

export const INITIAL_CALLOUTS = 2;

/** Substance first, then style: the same order everywhere, so numbers stay put. */
export function orderAudit(audit: AuditItem[]): AuditItem[] {
  const { substance, style } = groupAudit(audit);
  return [...substance, ...style];
}

interface Segment { text: string; item?: AuditItem; number?: number }

export function segmentBaseline(baseline: string, items: AuditItem[]): Segment[] {
  const spans = items
    .map((item, i) => ({ item, number: i + 1, start: item.quote ? baseline.indexOf(item.quote) : -1 }))
    .filter((s) => s.start >= 0)
    .sort((a, b) => a.start - b.start);
  const out: Segment[] = [];
  let at = 0;
  for (const { item, number, start } of spans) {
    if (start < at) continue; // Overlapping quote: its callout still appears below.
    if (start > at) out.push({ text: baseline.slice(at, start) });
    out.push({ text: item.quote as string, item, number });
    at = start + (item.quote as string).length;
  }
  if (at < baseline.length) out.push({ text: baseline.slice(at) });
  return out;
}

export function HighlightedDraft({ baseline, items }: { baseline: string; items: AuditItem[] }) {
  return (
    <div className="whitespace-pre-wrap break-words leading-relaxed text-foreground/90" data-testid="baseline">
      {segmentBaseline(baseline, items).map((s, i) =>
        s.item ? (
          <mark
            key={i}
            className={cn(
              'box-decoration-clone rounded-sm px-0.5 text-foreground underline underline-offset-4',
              isSubstanceTag(s.item.tag) ? 'bg-destructive/25 decoration-destructive decoration-2' : 'bg-secondary/15 decoration-secondary decoration-dotted decoration-2',
            )}
          >
            <DraftText text={s.text} />
            <sup className="ml-0.5 select-none font-bold no-underline"><span className="sr-only"> (issue </span>{s.number}<span className="sr-only">)</span></sup>
          </mark>
        ) : (
          <span key={i}><DraftText text={s.text} /></span>
        ),
      )}
    </div>
  );
}

function Callout({ item, number }: { item: AuditItem; number: number }) {
  const substance = isSubstanceTag(item.tag);
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', substance ? 'bg-destructive text-black' : 'bg-secondary text-secondary-foreground')}
      >
        {number}
      </span>
      <div className="min-w-0">
        <p className="font-semibold leading-snug"><span className="sr-only">Issue {number}: </span>{tagLabel(item.tag)}</p>
        {item.quote === null && <p className="text-sm italic text-muted-foreground">Missing from the draft</p>}
        <p className="mt-0.5 leading-relaxed text-muted-foreground">{item.explanation}</p>
      </div>
    </li>
  );
}

export function AuditCallouts({ audit, expanded, onExpand }: { audit: AuditItem[]; expanded: boolean; onExpand: () => void }) {
  const all = useRef<HTMLHeadingElement>(null);
  const ordered = orderAudit(audit);
  const { substance, style } = groupAudit(ordered);
  const present = new Set(audit.map((a) => a.tag));
  const rest = ordered.length - INITIAL_CALLOUTS;

  if (!expanded) {
    return (
      <div>
        <h2 className="mb-3 text-lg font-bold">What’s off</h2>
        <ol className="space-y-4">
          {ordered.slice(0, INITIAL_CALLOUTS).map((item, i) => <Callout key={item.id} item={item} number={i + 1} />)}
        </ol>
        {rest > 0 && (
          <button
            type="button"
            className={cn(secondaryButton, 'mt-4 w-full')}
            onClick={() => {
              onExpand();
              requestAnimationFrame(() => all.current?.focus({ preventScroll: true }));
            }}
          >
            Reveal what’s off ({rest} more)
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <div>
        <h2 ref={all} tabIndex={-1} className="mb-1 text-lg font-bold outline-none">What it says</h2>
        <p className="mb-3 text-sm text-muted-foreground">Facts, promises and gaps. Fix these first.</p>
        <ol className="space-y-4">
          {substance.map((item) => <Callout key={item.id} item={item} number={ordered.indexOf(item) + 1} />)}
        </ol>
      </div>
      {style.length > 0 && (
        <div>
          <h2 className="mb-1 text-lg font-bold">How it says it</h2>
          <p className="mb-3 text-sm text-muted-foreground">Habits that make a message longer without helping the reader.</p>
          <ol className="space-y-4" start={substance.length + 1}>
            {style.map((item) => <Callout key={item.id} item={item} number={ordered.indexOf(item) + 1} />)}
          </ol>
        </div>
      )}
      <details className="group rounded-lg border border-border">
        <summary className={cn('flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden', focusRing)}>
          All eight writing habits
          <span aria-hidden className="text-xl leading-none text-muted-foreground transition-transform group-open:rotate-45 motion-reduce:transition-none">+</span>
        </summary>
        <div className="px-4 pb-4">
          <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
            People write this way too, so none of these prove AI wrote something. Change them only when they get in the reader’s way.
          </p>
          <ul className="divide-y divide-border">
            {STYLE_TAGS.map((id) => (
              <li key={id} className="py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="font-semibold">{STYLE_PATTERNS[id].label}</p>
                  <p className={cn('text-xs font-medium', present.has(id) ? 'text-secondary' : 'text-muted-foreground')}>{present.has(id) ? 'In this draft' : 'Not flagged here'}</p>
                </div>
                <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{STYLE_PATTERNS[id].lookFor}. {STYLE_PATTERNS[id].principle}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground"><span className="text-foreground">Fine as it is:</span> <span className="whitespace-pre-line">“{STYLE_PATTERNS[id].keep}”</span></p>
              </li>
            ))}
          </ul>
        </div>
      </details>
    </div>
  );
}
