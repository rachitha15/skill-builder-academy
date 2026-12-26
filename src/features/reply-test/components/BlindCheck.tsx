import { useState } from 'react';
import { CHECKS, getCheck } from '../core';
import type { Answer } from '../state-machine';
import { feedbackFor } from '../feedback';
import { SpotTheLine } from './SpotTheLine';
import { Panel, ScreenHeading, focusRing, secondaryButton } from './ui';
import { cn } from '@/lib/utils';

export function BlindCheck({ id, answer, onAnswer, onPick }: { id: string; answer: Answer | null; onAnswer: (answer: Answer) => void; onPick: (id: string) => void }) {
  const check = getCheck(id)!;
  const [wanted, setWanted] = useState(id);
  return (
    <>
      <ScreenHeading>Would you send this one?</ScreenHeading>
      <SpotTheLine key={id} situation={check} answer={answer} onAnswer={onAnswer} feedback={answer === null ? null : feedbackFor(answer, check.draft)} />
      {answer !== null && (
        <section aria-labelledby="better" className="mt-6">
          <h2 id="better" className="text-lg font-bold">A better reply</h2>
          <Panel className="mt-3 border-primary">
            <p data-testid="better-reply" className="leading-relaxed">{check.better}</p>
          </Panel>
          <p className="mt-2 text-muted-foreground">{check.betterWhy}</p>
        </section>
      )}
      <div className="mt-8 border-t border-border pt-5">
        <label htmlFor="job" className="mb-1.5 block text-sm font-semibold">Try a different job</label>
        <div className="flex flex-wrap gap-2">
        <select id="job" value={wanted} onChange={(e) => setWanted(e.target.value)} className={cn('block min-h-12 min-w-0 flex-1 basis-full sm:basis-52 rounded-md border border-foreground/25 bg-card px-3 text-base text-foreground', focusRing)}>
          {CHECKS.map((c) => <option key={c.id} value={c.id}>{ROLE_LABELS[c.roleId]}: {c.title.toLowerCase()}</option>)}
        </select>
          <button type="button" disabled={wanted === id} onClick={() => onPick(wanted)} className={cn(secondaryButton, 'min-h-12 w-full sm:w-auto')}>Show this one</button>
        </div>
      </div>
    </>
  );
}

const ROLE_LABELS = {
  general: 'General office', operations: 'Operations', customer_support: 'Customer support', marketing_sales: 'Marketing and sales',
  finance: 'Finance', engineering_it: 'Engineering and IT', people_hr: 'People and HR',
} as const;
