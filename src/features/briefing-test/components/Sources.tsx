import { useId, useState } from 'react';
import { ChevronDown, FileText, MessageSquare, Phone, Table2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Choice } from '@/features/reply-test/components/Feedback';
import { focusRing } from '@/features/reply-test/components/ui';
import type { Claim, Ref, Source } from '../sources';
import { MESSAGE, PHONES, SWAP, refLabel } from '../sources';

const iconFor = (s: Source) => (s === PHONES ? Phone : s === MESSAGE || s === SWAP ? MessageSquare : s.columns ? Table2 : FileText);
export function SourceIcon({ source, className }: { source: Source; className?: string }) {
  const Icon = iconFor(source);
  return <Icon aria-hidden className={cn('h-5 w-5 shrink-0 text-primary', className)} />;
}

const marked = 'bg-primary/20 shadow-[inset_3px_0_0_hsl(var(--primary))] forced-colors:outline forced-colors:outline-2';

/** The whole document. Every one is a few lines long, so the line that matters is marked where it sits. */
export function SourceDoc({ source, lines = [] }: { source: Source; lines?: string[] }) {
  const on = (id: string) => lines.includes(id);
  const Here = () => <span className="sr-only">This is the line: </span>;
  if (!source.columns) {
    return (
      <ol className="space-y-0.5 text-[0.9375rem] leading-snug">
        {source.lines.map((l, i) => (
          <li key={l.id} data-marked={on(l.id) || undefined} className={cn('flex gap-3 rounded-sm px-3 py-1.5', on(l.id) ? marked : lines.length > 0 && 'text-muted-foreground')}>
            <span aria-hidden className="w-3 shrink-0 text-sm text-muted-foreground">{i + 1}</span>
            <span className="min-w-0">{on(l.id) && <Here />}{l.cells[0]}</span>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <table className="w-full text-left text-[0.9375rem] leading-snug">
      <caption className="sr-only">{source.name}</caption>
      <thead>
        <tr>{source.columns.map((c, i) => <th key={c} scope="col" className={cn('px-3 pb-1 text-sm font-normal text-muted-foreground', i > 0 && /^\d/.test(source.lines[0].cells[i]) && 'text-right')}>{c}</th>)}</tr>
      </thead>
      <tbody>
        {source.lines.map((l) => (
          <tr key={l.id} data-marked={on(l.id) || undefined} className={cn(on(l.id) ? marked : lines.length > 0 && 'text-muted-foreground')}>
            {l.cells.map((cell, i) => i === 0
              ? <th key={i} scope="row" className="px-3 py-1.5 font-normal">{on(l.id) && <Here />}{cell}</th>
              : <td key={i} className={cn('px-3 py-1.5', /^\d/.test(cell) && 'text-right tabular-nums')}>{cell}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const toggleLink = cn('inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded text-sm text-foreground underline decoration-primary decoration-2 underline-offset-4', focusRing);
const arrow = (open: boolean) => <ChevronDown aria-hidden className={cn('h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none', open && 'rotate-180')} />;

/** A document that opens where it is. With `onGive`, it can also be handed to Pip. */
export function SourceCard({ source, given, onGive, onOpen }: { source: Source; given?: boolean; onGive?: () => void; onOpen: () => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const look = (
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => { if (!open) onOpen(); setOpen(!open); }} className={toggleLink}>
      {open ? 'Close' : 'Look inside'}<span className="sr-only">: {source.name}</span> {arrow(open)}
    </button>
  );
  return (
    <div className={cn('rounded-lg border bg-card p-2', given ? 'border-primary' : 'border-border')}>
      <div className="flex flex-wrap items-center gap-x-3">
        {onGive
          ? <Choice on={!!given} onClick={onGive} className="min-w-0 flex-1 basis-40 border-transparent bg-transparent">{source.name}</Choice>
          : <h2 className="flex min-h-11 min-w-0 flex-1 basis-40 items-center gap-2.5 px-2 font-semibold"><SourceIcon source={source} /> {source.name}</h2>}
        <div className="px-2">{look}</div>
      </div>
      <p className="px-2 pb-1 text-sm text-muted-foreground">{source.note}</p>
      <div id={id} hidden={!open} className="border-t border-border py-2"><SourceDoc source={source} /></div>
    </div>
  );
}

/** What Pip says, with the lines it came from one tap away, right underneath. */
export function ClaimItem({ claim, onOpen, strong }: { claim: Claim; onOpen: () => void; strong?: boolean }) {
  return (
    <li className="py-2.5">
      <p className={cn('leading-snug', strong && 'font-semibold')}>{claim.text}</p>
      <Evidence refs={claim.refs} onOpen={onOpen} />
    </li>
  );
}

export function Evidence({ refs, onOpen, startOpen }: { refs: Ref[]; onOpen: () => void; startOpen?: boolean }) {
  const id = useId();
  const [open, setOpen] = useState<number | null>(startOpen ? 0 : null);
  if (!refs.length) return null;
  return (
    <>
      <div className="flex flex-wrap gap-x-5">
        {refs.map((ref, i) => (
          <button key={refLabel(ref)} type="button" aria-expanded={open === i} aria-controls={`${id}-${i}`} onClick={() => { if (open !== i) onOpen(); setOpen(open === i ? null : i); }} className={cn(toggleLink, 'text-left')}>
            <span className="sr-only">Show the source: </span>{refLabel(ref)} {arrow(open === i)}
          </button>
        ))}
      </div>
      {refs.map((ref, i) => (
        <div key={refLabel(ref)} id={`${id}-${i}`} data-testid="evidence" hidden={open !== i} className="drop-in mb-1 rounded-md border border-border bg-background py-2"><SourceDoc {...ref} /></div>
      ))}
    </>
  );
}
