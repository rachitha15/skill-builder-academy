import { cn } from '@/lib/utils';
import type { GoalId } from '../core';
import { BRIEF_FIELDS, FIELD_NAMES, GOALS, GOAL_IDS, GOAL_QUESTION, STARTING_BRIEF } from '../core';
import { ChoiceCard, ScreenHeading } from './ui';

export function ImproveBrief({ goal, onGoal }: { goal: GoalId | null; onGoal: (goal: GoalId) => void }) {
  const outcome = goal ? GOALS[goal] : null;
  return (
    <>
      <ScreenHeading>{GOAL_QUESTION}</ScreenHeading>
      <fieldset>
        <legend className="sr-only">{GOAL_QUESTION}</legend>
        <div className="grid gap-2.5">
          {GOAL_IDS.map((id) => (
            <ChoiceCard key={id} name="goal" value={id} checked={goal === id} onChange={() => onGoal(id)} label={GOALS[id].label} />
          ))}
        </div>
      </fieldset>
      <p role="status" data-testid="goal-feedback" className={cn('leading-relaxed', outcome && 'mt-5')}>{outcome?.feedback}</p>

      <section aria-labelledby="brief-heading" className="mt-7">
        <h2 id="brief-heading" className="text-lg font-bold">Your brief for the AI</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {outcome ? 'Your choice filled in the highlighted parts.' : 'Two of the five parts are filled in. Your answer decides the rest.'}
        </p>
        <dl data-testid="brief" className="mt-3 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {BRIEF_FIELDS.map((field) => {
            const text = outcome ? outcome.brief[field] : STARTING_BRIEF[field];
            const changed = !!outcome?.changed.includes(field);
            return (
              <div key={field} data-field={field} data-changed={changed || undefined} className={cn('grid gap-x-4 px-4 py-3 sm:grid-cols-[7rem_1fr]', changed && 'bg-primary/10 shadow-[inset_4px_0_0_hsl(var(--primary))]')}>
                <dt className="font-semibold">{FIELD_NAMES[field].label}{changed && <span className="sr-only"> (changed by your choice)</span>}</dt>
                <dd className={cn('leading-snug', text ? 'text-foreground/90' : 'italic text-muted-foreground')}>{text ?? FIELD_NAMES[field].asks}</dd>
              </div>
            );
          })}
        </dl>
      </section>
    </>
  );
}
