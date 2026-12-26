import type { RefObject } from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { GoalId } from '../core';
import { BRIEF_FIELDS, FIELD_NAMES, GOALS, PROMPT_CARD, STYLE_PATTERNS, STYLE_TAGS } from '../core';
import type { OptionalScreen } from '../state-machine';
import { Disclosure, EditableText, ScreenHeading, focusRing } from './ui';

const EXTRAS: { screen: OptionalScreen; title: string; detail: string }[] = [
  { screen: 'style', title: 'Train your AI Intern', detail: 'Pick how you sound. Get instructions to save once.' },
  { screen: 'check', title: 'Try one more, with no hints', detail: 'A different job, a different bad draft.' },
  { screen: 'setup', title: 'Use it on your real email', detail: 'Set it up in ChatGPT or Claude.' },
];

export function PromptCard({ goal, value, onChange, target, onOpen }: {
  goal: GoalId | null; value: string; onChange: (value: string) => void; target: RefObject<HTMLTextAreaElement>; onOpen: (screen: OptionalScreen) => void;
}) {
  return (
    <>
      <ScreenHeading eyebrow={goal ? 'That’s the test. This is yours to keep.' : 'Yours to keep'}>Your email prompt</ScreenHeading>
      <p className="-mt-2 mb-4 leading-relaxed text-muted-foreground">
        The five fields change with each email. The rest stays the same, so you can save it once.
      </p>
      <EditableText id="prompt" ref={target} label="Edit it if you like" value={value} onChange={onChange} />
      {value !== PROMPT_CARD && (
        <button type="button" onClick={() => onChange(PROMPT_CARD)} className={cn('mt-1 inline-flex min-h-11 items-center rounded text-sm text-muted-foreground underline underline-offset-4', focusRing)}>
          Undo my edits
        </button>
      )}

      <div className="mt-5 space-y-3">
        {goal && (
          <Disclosure summary="See the fields filled in for Maya’s email">
            <dl className="space-y-2">
              {BRIEF_FIELDS.map((f) => (
                <div key={f}>
                  <dt className="inline font-semibold">{FIELD_NAMES[f].label}: </dt>
                  <dd className="inline leading-relaxed text-muted-foreground">{GOALS[goal].brief[f]}</dd>
                </div>
              ))}
            </dl>
          </Disclosure>
        )}
        <Disclosure summary="The eight habits it cleans up">
          <dl className="space-y-3.5">
            {STYLE_TAGS.map((t) => (
              <div key={t}>
                <dt className="font-semibold">{STYLE_PATTERNS[t].label}</dt>
                <dd className="leading-relaxed text-muted-foreground"><span className="italic">{STYLE_PATTERNS[t].example}</span> {STYLE_PATTERNS[t].fix}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-muted-foreground">People write like this too, so it doesn’t prove anyone used AI.</p>
        </Disclosure>
      </div>

      <section aria-labelledby="extras" className="mt-9">
        <h2 id="extras" className="text-lg font-bold">If you have another minute</h2>
        <ul className="mt-3 divide-y divide-border border-y border-border">
          {EXTRAS.map((e) => (
            <li key={e.screen}>
              <button type="button" onClick={() => onOpen(e.screen)} className={cn('flex w-full items-center justify-between gap-4 rounded px-1 py-4 text-left transition-colors hover:bg-foreground/5', focusRing)}>
                <span>
                  <span className="block font-semibold">{e.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{e.detail}</span>
                </span>
                <ArrowRight aria-hidden className="h-5 w-5 shrink-0 text-primary" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
