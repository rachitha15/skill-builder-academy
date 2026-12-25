import type { Fact } from '../core';
import { FACT_GROUPS } from '../labels';

export function Facts({ facts }: { facts: Fact[] }) {
  return (
    <dl className="space-y-4">
      {FACT_GROUPS.map(({ kind, heading }) => {
        const items = facts.filter((f) => f.kind === kind);
        if (!items.length) return null;
        return (
          <div key={kind} className={kind === 'unknown' ? 'border-l-2 border-secondary pl-3' : 'border-l-2 border-foreground/20 pl-3'}>
            <dt className="text-sm font-semibold text-foreground">{heading}</dt>
            {items.map((f) => (
              <dd key={f.id} className="mt-1 leading-relaxed text-muted-foreground">{f.text}</dd>
            ))}
          </div>
        );
      })}
    </dl>
  );
}
