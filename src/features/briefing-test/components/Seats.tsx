import { cn } from '@/lib/utils';
import type { Tally } from '../sources';
import { CAPACITY, NEEDED } from '../sources';

/**
 * The room, one square for each place. `moved` counts the confirmed seats that were held a moment
 * ago: with `animate`, those fill in one by one, in the same squares they already had.
 */
export function Seats({ tally, moved = 0, animate }: { tally: Tally; moved?: number; animate?: boolean }) {
  const { confirmed, held, left } = tally;
  return (
    <figure>
      <div
        role="img" aria-label={`${CAPACITY} places: ${confirmed} confirmed, ${held} on hold, ${left - held} empty. You need ${NEEDED} confirmed.`}
        className="grid grid-cols-10 gap-[7px]"
      >
        {Array.from({ length: CAPACITY }, (_, i) => {
          const turn = i - (confirmed - moved);
          const justMoved = i < confirmed && turn >= 0;
          return (
            <span
              key={i} data-seat={i < confirmed ? 'confirmed' : i < confirmed + held ? 'held' : 'empty'}
              className={cn('seat', i < confirmed ? 'seat-confirmed' : i < confirmed + held && 'seat-held', i + 1 === NEEDED && 'seat-needed', animate && justMoved && 'seat-moved')}
              style={justMoved ? ({ '--turn': turn } as React.CSSProperties) : undefined}
            />
          );
        })}
      </div>
      <figcaption aria-hidden className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <Key className="seat-confirmed">{confirmed} confirmed</Key>
        {held > 0 && <Key className="seat-held">{held} on hold</Key>}
        <Key>{left - held} empty</Key>
        <span className="inline-flex items-center gap-1.5"><span className="h-4 w-[3px] rounded-sm bg-foreground forced-color-adjust-none forced-colors:bg-[CanvasText]" /> {NEEDED} needed</span>
      </figcaption>
    </figure>
  );
}

const Key = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1.5"><span className={cn('seat !h-3.5 w-3.5', className)} /> {children}</span>
);

export function Stamp({ ready, className }: { ready: boolean; className?: string }) {
  return (
    <span className={cn('inline-block rounded-md border-2 px-2.5 py-0.5 font-display text-lg font-bold', ready ? 'border-primary bg-primary text-primary-foreground forced-colors:border-[Highlight]' : 'border-secondary text-secondary', className)}>
      {ready ? 'Ready' : 'Wait'}
    </span>
  );
}
