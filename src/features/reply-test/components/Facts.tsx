import { ArrowRight, Check, HelpCircle } from 'lucide-react';
import type { Fact, FactKind } from '../core';

const KINDS: Record<FactKind, { icon: typeof Check; name: string; color: string }> = {
  known: { icon: Check, name: 'Known:', color: 'text-foreground/70' },
  unknown: { icon: HelpCircle, name: 'Not known:', color: 'text-secondary' },
  permitted_action: { icon: ArrowRight, name: 'What you can do:', color: 'text-primary' },
};

export function Facts({ facts }: { facts: Fact[] }) {
  return (
    <ul className="space-y-1.5 text-[0.9375rem] leading-snug">
      {facts.map(({ kind, text }) => {
        const { icon: Icon, name, color } = KINDS[kind];
        return (
          <li key={text} className="flex gap-2.5">
            <Icon aria-hidden className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
            <span className="text-foreground/85"><span className="sr-only">{name} </span>{text}</span>
          </li>
        );
      })}
    </ul>
  );
}
