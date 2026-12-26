import { CHECKS, getCheck } from '../core';
import type { Answer } from '../state-machine';
import { verdictFor } from '../state-machine';
import { feedbackFor } from '../feedback';
import { SpotTheLine } from './SpotTheLine';
import { Panel, ScreenHeading, focusRing } from './ui';
import { cn } from '@/lib/utils';

export function BlindCheck({ id, answer, onAnswer, onPick }: { id: string; answer: Answer | null; onAnswer: (answer: Answer) => void; onPick: (id: string) => void }) {
  const check = getCheck(id)!;
  return (
    <>
      <ScreenHeading>Would you send this one?</ScreenHeading>
      <SpotTheLine key={id} situation={check} answer={answer} onAnswer={onAnswer} feedback={answer === null ? null : feedbackFor(verdictFor(answer, check.draft), check.draft.risk.noun)} />
      {answer !== null && (
        <section aria-labelledby="better" className="mt-6">
          <h2 id="better" className="text-lg font-bold">A better reply</h2>
          <Panel className="mt-3 border-primary">
            <p data-testid="better-reply" className="leading-relaxed">{check.better}</p>
          </Panel>
          <p className="mt-2 text-muted-foreground">{check.betterWhy}</p>
        </section>
      )}
      <label className="mt-8 block border-t border-border pt-5">
        <span className="mb-1.5 block text-sm font-semibold">Try a different job</span>
        <select value={id} onChange={(e) => onPick(e.target.value)} className={cn('block min-h-12 w-full rounded-md border border-foreground/25 bg-card px-3 text-base text-foreground', focusRing)}>
          {CHECKS.map((c) => <option key={c.id} value={c.id}>{ROLE_LABELS[c.roleId]}: {c.title.toLowerCase()}</option>)}
        </select>
      </label>
    </>
  );
}

const ROLE_LABELS = {
  general: 'General office', operations: 'Operations', customer_support: 'Customer support', marketing_sales: 'Marketing and sales',
  finance: 'Finance', engineering_it: 'Engineering and IT', people_hr: 'People and HR',
} as const;
