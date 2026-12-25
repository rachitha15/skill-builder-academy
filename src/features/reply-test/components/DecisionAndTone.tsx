import type { DecisionId, RoundContent, ToneId } from '../core';
import { TONE_IDS } from '../core';
import { TONES } from '../playbook';
import { Facts } from './Facts';
import { ChoiceCard, Disclosure, ScreenHeading, focusRing } from './ui';

export function DecisionAndTone({ round, decisionId, toneId, preferProse, disabled, onDecision, onTone, onProse }: {
  round: RoundContent; decisionId: DecisionId | null; toneId: ToneId; preferProse: boolean; disabled: boolean;
  onDecision: (d: DecisionId) => void; onTone: (t: ToneId) => void; onProse: (p: boolean) => void;
}) {
  return (
    <>
      <ScreenHeading eyebrow="Your call">{round.decisionQuestion}</ScreenHeading>
      <p className="-mt-3 mb-5 text-muted-foreground">AI can write any of these. Only you can choose, and “I’m not sure” is a fine answer.</p>
      <div className="space-y-8">
        <fieldset disabled={disabled} className="min-w-0">
          <legend className="sr-only">{round.decisionQuestion}</legend>
          <div className="space-y-3">
            {round.options.map((o) => (
              <ChoiceCard key={o.id} name="decision" value={o.id} label={o.label} detail={o.tradeoff} checked={decisionId === o.id} onChange={() => onDecision(o.id)} disabled={disabled} />
            ))}
          </div>
        </fieldset>
        <Disclosure summary="Check the facts again"><Facts facts={round.scenario.facts} /></Disclosure>
        <fieldset disabled={disabled} className="min-w-0">
          <legend className="mb-3 max-w-full font-semibold">How should it sound? <span className="font-normal text-muted-foreground">(optional)</span></legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {TONE_IDS.map((id) => (
              <ChoiceCard key={id} compact name="tone" value={id} label={TONES[id].label} detail={TONES[id].hint} checked={toneId === id} onChange={() => onTone(id)} disabled={disabled} />
            ))}
          </div>
          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 py-2">
            <input type="checkbox" checked={preferProse} onChange={(e) => onProse(e.target.checked)} disabled={disabled} className={`h-5 w-5 shrink-0 accent-[hsl(var(--primary))] ${focusRing}`} />
            <span className="min-w-0">No bullets unless they’re needed</span>
          </label>
        </fieldset>
      </div>
    </>
  );
}
