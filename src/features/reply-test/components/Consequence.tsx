import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { GoalId } from '../core';
import { CHALLENGE, GOALS, ORIGINAL_EFFECT, ORIGINAL_RESPONSE } from '../core';
import type { Verdict } from '../state-machine';
import { Panel, ScreenHeading } from './ui';

const LEARNED: Record<Verdict, string> = {
  caught: 'You caught the false promise yourself. That is the line that matters.',
  slop: 'You went for the annoying line. Next time, check the promises first: who has to keep them, and did they agree?',
  fine: 'Your line wasn’t the dangerous one. Next time, check the promises first: who has to keep them, and did they agree?',
  unsure: 'The thing to look for: promises. Who has to keep them, and did they agree?',
  skipped: 'The thing to look for: promises. Who has to keep them, and did they agree?',
};

export function Consequence({ goal, verdict }: { goal: GoalId; verdict: Verdict }) {
  const outcome = GOALS[goal];
  const risky = CHALLENGE.draft.lines.find((l) => l.kind === 'risk')!;
  const at = outcome.reply.indexOf(outcome.fix);
  return (
    <>
      <ScreenHeading>{outcome.headline}</ScreenHeading>
      <div className="space-y-4">
        <Version title="Before" tone="bad" response={ORIGINAL_RESPONSE} effect={ORIGINAL_EFFECT}>
          <span aria-hidden>… </span>{risky.text}<span aria-hidden> …</span>
        </Version>
        <Version title="After" tone="good" response={outcome.response} effect={outcome.effect}>
          <span data-testid="improved-reply">
            {outcome.reply.slice(0, at)}
            <mark className="rounded bg-primary/25 px-0.5 text-foreground">{outcome.fix}</mark>
            {outcome.reply.slice(at + outcome.fix.length)}
          </span>
        </Version>
        <p className="text-sm text-muted-foreground">We wrote the After email and Maya’s answers for this example. Your AI tool and your manager may answer differently.</p>
      </div>

      <p data-testid="learned" className="mt-7 border-l-4 border-primary pl-4 text-lg leading-relaxed">{LEARNED[verdict]}</p>

      <section aria-labelledby="credit" className="mt-7">
        <h2 id="credit" className="text-lg font-bold">Who did what</h2>
        <Panel className="mt-3 p-0 sm:p-0">
          <dl className="divide-y divide-border">
            {([['You supplied', outcome.credit.you], ['The AI’s part', outcome.credit.ai], ['Still Maya’s call', outcome.credit.them]] as const).map(([name, text]) => (
              <div key={name} className="grid gap-x-4 px-4 py-3 sm:grid-cols-[9rem_1fr]">
                <dt className="font-semibold">{name}</dt>
                <dd className="leading-snug text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </section>
    </>
  );
}

function Version({ title, tone, response, effect, children }: { title: string; tone: 'bad' | 'good'; response: string; effect: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={cn('rounded-lg border bg-card p-4', tone === 'good' ? 'border-primary' : 'border-border')}>
      <h2 className={cn('text-sm font-bold', tone === 'good' ? 'text-primary' : 'text-muted-foreground')}>{title}</h2>
      <p className="mt-1.5 leading-relaxed">{children}</p>
      <div className="mt-4 border-t border-border pt-3">
        <p className="text-sm text-muted-foreground">Maya might reply (simulated):</p>
        <p className="mt-1.5 w-fit rounded-lg rounded-tl-none bg-muted px-3.5 py-2.5 leading-snug">{response}</p>
        <p className="mt-2 text-sm font-semibold">{effect}</p>
      </div>
    </section>
  );
}
