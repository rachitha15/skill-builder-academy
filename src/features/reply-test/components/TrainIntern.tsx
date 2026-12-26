import type { RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StyleInput, StylePreferences } from '../core';
import { GREETINGS, GREETING_LABELS, PROVIDER_NAMES, SIGNOFFS, SIGNOFF_LABELS, STYLE_LIMITS, hasPhrase, splitDislikes } from '../core';
import type { StyleDraft } from '../style-draft';
import { instructionsOf, profileOf, styleInputOf } from '../style-draft';
import type { Stylist } from '../stylist';
import { StylistError } from '../stylist';
import { ChoiceCard, Disclosure, EditableText, Panel, ScreenHeading, focusRing, secondaryButton } from './ui';

const PAIRS = [
  { key: 'warmth', legend: 'Tone', options: [['direct', 'Direct'], ['warm', 'Warm']] },
  { key: 'formality', legend: 'Formality', options: [['casual', 'Casual'], ['formal', 'Formal']] },
  { key: 'length', legend: 'Length', options: [['brief', 'Brief'], ['detailed', 'Detailed']] },
] as const;
const field = cn('block min-h-12 w-full rounded-md border border-foreground/25 bg-card px-3 py-2.5 text-base text-foreground placeholder:text-muted-foreground/80', focusRing);

export function TrainIntern({ value, goal, onChange, stylist, sessionId, target, onPersonalized }: {
  value: StyleDraft; goal: StyleInput['goal']; onChange: (update: (previous: StyleDraft) => StyleDraft) => void;
  stylist: Stylist | null; sessionId: string; target: RefObject<HTMLTextAreaElement>; onPersonalized: (method: 'template' | 'model') => void;
}) {
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const input = styleInputOf(value, goal);
  const profile = profileOf(value, goal);
  const hasSample = input.samples.length > 0;
  const rebuilt = profile.instructions;
  const byModel = value.model?.goal === goal;
  const stillThere = splitDislikes(value.dislikes).filter((d) => d.length > 2 && hasPhrase(profile.sampleReply, d));

  // Any change to the input makes an earlier model answer out of date.
  const set = (patch: Partial<StyleDraft>) => {
    request.current?.abort();
    onChange((d) => ({ ...d, ...patch, model: null, failure: null }));
  };
  const setPreference = (patch: Partial<StylePreferences>) => set({ preferences: { ...value.preferences, ...patch } });

  const personalize = async () => {
    if (!stylist || busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const model = await stylist.personalize(input, sessionId, controller.signal);
      if (controller.signal.aborted) return;
      // Instructions edited by hand stay. The link under them switches to this version.
      onChange((d) => ({ ...d, model: { goal, profile: model }, failure: null }));
      onPersonalized('model');
    } catch (error) {
      if (controller.signal.aborted) return;
      onChange((d) => ({ ...d, failure: error instanceof StylistError ? error.reason : 'unavailable' }));
      onPersonalized('template');
    } finally {
      if (request.current === controller) request.current = null;
      setBusy(false);
    }
  };

  const source = byModel
    ? `Style rules and sample written by AI (${PROVIDER_NAMES[stylist!.provider]}) from your example and choices. We checked them automatically, so read them before you use them.`
    : profile.styleRules.length
      ? 'This example follows your choices above. Your own email only shaped the instructions below: sentence length, punctuation and lists. No AI was used.'
      : 'Based on your choices, not on how you actually write. No AI was used.';

  return (
    <>
      <ScreenHeading eyebrow="Optional">Train your AI Intern</ScreenHeading>
      <p className="-mt-2 mb-6 leading-relaxed text-muted-foreground">Pick how you like to sound. The example and your instructions update as you go.</p>

      <div className="space-y-2">
        {PAIRS.map(({ key, legend, options }) => (
          <fieldset key={key}>
            <legend className="sr-only">{legend}</legend>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
              {options.map(([id, label]) => (
                <ChoiceCard key={id} compact name={key} value={id} checked={value.preferences[key] === id} onChange={() => setPreference({ [key]: id } as Partial<StylePreferences>)} label={label} />
              ))}
            </div>
          </fieldset>
        ))}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2 pt-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Greeting</span>
            <select className={field} value={value.preferences.greeting} onChange={(e) => setPreference({ greeting: e.target.value as StylePreferences['greeting'] })}>
              {GREETINGS.map((g) => <option key={g} value={g}>{GREETING_LABELS[g]}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Sign-off</span>
            <select className={field} value={value.preferences.signoff} onChange={(e) => setPreference({ signoff: e.target.value as StylePreferences['signoff'] })}>
              {SIGNOFFS.map((g) => <option key={g} value={g}>{SIGNOFF_LABELS[g]}</option>)}
            </select>
          </label>
        </div>
      </div>

      <section aria-labelledby="sample-heading" className="mt-6">
        <h2 id="sample-heading" className="text-lg font-bold">How that sounds</h2>
        <Panel className="mt-3">
          <p data-testid="sample-reply" className="whitespace-pre-line leading-relaxed">{profile.sampleReply}</p>
        </Panel>
        <p data-testid="style-source" className="mt-2 text-sm leading-relaxed text-muted-foreground">{source}</p>
      </section>

      <div className="mt-8 space-y-5">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Phrases you never want to see <span className="font-normal text-muted-foreground">(optional)</span></span>
          <input type="text" autoComplete="off" className={field} maxLength={STYLE_LIMITS.dislikes} placeholder="circle back, touch base" value={value.dislikes} onChange={(e) => set({ dislikes: e.target.value })} />
        </label>
        {stillThere.length > 0 && (
          <p data-testid="still-there" className="text-sm leading-relaxed">The example above is fixed, so it still says {stillThere.map((d) => `“${d}”`).join(' and ')}. Your instructions tell the AI not to.</p>
        )}
        <Disclosure summary="Add your own rules or writing (optional)">
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold">Your own rules</span>
              <textarea rows={2} className={field} maxLength={STYLE_LIMITS.rules} placeholder="Put the deadline in the first line." value={value.rules} onChange={(e) => set({ rules: e.target.value })} />
            </label>
            <p className="rounded-md bg-muted px-3 py-2.5 text-sm leading-relaxed">
              <strong>Before you paste an email:</strong> use only one that you wrote and may share. Take out names, companies, numbers and anything confidential.
            </p>
            {([0, 1] as const).map((i) => (
              <label key={i} className="block">
                <span className="mb-1.5 block text-sm font-semibold">{i === 0 ? 'A short email you wrote' : 'Another one'}</span>
                <textarea
                  rows={4}
                  autoComplete="off"
                  className={field}
                  maxLength={STYLE_LIMITS.sample}
                  value={value.samples[i]}
                  onChange={(e) => set({ samples: i === 0 ? [e.target.value, value.samples[1]] : [value.samples[0], e.target.value] })}
                />
              </label>
            ))}
            {!stylist && <p className="text-sm text-muted-foreground">Your text stays in this browser tab. Nothing is sent, and a refresh clears it.</p>}
            {stylist && (
              <div>
                <p className="mb-2 text-sm leading-relaxed text-muted-foreground">
                  Your text stays in this tab unless you press the button. Then your examples, rules, phrases to avoid and choices go through our server to <strong className="text-foreground">{PROVIDER_NAMES[stylist.provider]}</strong>, an AI provider, once. We don’t save them. {PROVIDER_NAMES[stylist.provider]}’s own terms apply to what it receives.
                </p>
                <button type="button" className={cn(secondaryButton, 'w-full')} disabled={!hasSample || busy} onClick={personalize}>
                  {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
                  {busy ? 'Reading your example' : hasSample ? `Send to ${PROVIDER_NAMES[stylist.provider]} and personalize` : 'Add an example to use AI'}
                </button>
              </div>
            )}
          </div>
        </Disclosure>
      </div>
      <p role="status" data-testid="style-status" className={cn((value.failure || byModel) && 'mt-3 rounded-md border px-3 py-2.5 text-sm leading-relaxed', value.failure ? 'border-secondary/50' : 'border-primary')}>
        {value.failure === 'busy' && 'The AI option has reached its limit for now. '}
        {value.failure === 'unavailable' && 'The AI option didn’t give us an answer we could use. '}
        {value.failure && (byModel ? 'The version it made earlier is still here.' : 'Everything on this page was built in your browser instead, and it’s ready to use.')}
        {!value.failure && byModel && (value.edited === null ? 'Done. The example above and the instructions below now use your style.' : 'Done. The example above now uses your style. Your edited instructions are unchanged.')}
      </p>

      <section aria-label="Your instructions" className="mt-8">
        <EditableText
          id="instructions"
          ref={target}
          label="Your standing instructions"
          hint={`${instructionsOf(value, goal).length.toLocaleString('en-US')} characters`}
          value={instructionsOf(value, goal)}
          onChange={(text) => onChange((d) => ({ ...d, edited: text === rebuilt ? null : text }))}
          reset={value.edited === null ? null : {
            label: 'Rebuild it from my choices', note: 'You’ve edited this, so your choices no longer change it.', onReset: () => onChange((d) => ({ ...d, edited: null })),
          }}
        />
      </section>
    </>
  );
}
