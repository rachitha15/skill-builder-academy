import type { RoleId } from '../core';
import { ROLE_IDS } from '../core';
import { ROLE_LABELS } from '../labels';
import { ChoiceCard, ScreenHeading } from './ui';

export function LandingRolePicker({ roleId, onRole, disabled }: { roleId: RoleId; onRole: (r: RoleId) => void; disabled: boolean }) {
  return (
    <>
      <ScreenHeading eyebrow="The Reply Test">Can AI make you better at writing work emails?</ScreenHeading>
      <p className="-mt-2 mb-7 max-w-prose text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
        Try a realistic workplace situation. Spot what AI gets wrong, make one decision, and take away your own AI writing playbook.
      </p>
      <fieldset disabled={disabled} className="min-w-0">
        <legend className="mb-3 max-w-full font-semibold">Pick the work closest to yours</legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-2">
          {ROLE_IDS.map((id) => (
            <ChoiceCard key={id} compact name="role" value={id} label={ROLE_LABELS[id]} checked={roleId === id} onChange={() => onRole(id)} disabled={disabled} />
          ))}
        </div>
      </fieldset>
      <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
        About five minutes. Free, no sign-up. All examples are fictional. Don’t use confidential work information.
      </p>
    </>
  );
}
