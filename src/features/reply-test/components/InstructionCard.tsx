import type { ReactNode, RefObject } from 'react';
import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Analytics, Rating } from '../analytics';
import { InternSays } from './Intern';
import { Disclosure, Panel, ScreenHeading, focusRing, secondaryButton } from './ui';

const Guide = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={cn('inline-flex min-h-11 items-center gap-1.5 rounded text-sm text-foreground underline underline-offset-4', focusRing)}>
    {children} <ExternalLink aria-hidden className="h-3.5 w-3.5 shrink-0" /><span className="sr-only">(opens in a new tab)</span>
  </a>
);

export function InstructionCard({ card, target, analytics }: { card: string; target: RefObject<HTMLDivElement>; analytics: Analytics }) {
  return (
    <>
      <ScreenHeading>Take your intern with you</ScreenHeading>
      <InternSays pose="helpful">Save this once in the AI tool you use. For each new email, just tell it the five things at the end.</InternSays>
      <Panel aria-label="Your instruction card" className="border-primary">
        <div ref={target} data-testid="card" className="leading-relaxed [overflow-wrap:anywhere]">
          {card.split('\n').map((line, i) => (
            // Real blocks, so selecting the card by hand keeps its line breaks.
            <p key={i} className={cn(!line && 'h-3', line && line === line.toUpperCase() && 'text-sm font-bold text-primary')}>{line}</p>
          ))}
        </div>
      </Panel>

      <div className="mt-5 space-y-3 leading-relaxed">
        <Disclosure summary="Save it in ChatGPT">
          <p>Open Settings, then Personalization, then Custom instructions. Paste the card there and save.</p>
          <p className="mt-2 text-muted-foreground">Free accounts can save 1,500 characters. This card has {card.length.toLocaleString('en-US')}.</p>
          <Guide href="https://help.openai.com/en/articles/8096356-chatgpt-custom-instructions">ChatGPT’s guide</Guide>
        </Disclosure>
        <Disclosure summary="Save it in Claude">
          <p>Click your initials, then Settings, then Your Claude. Paste the card under Instructions. In some versions, this page is called Account.</p>
          <Guide href="https://support.claude.com/en/articles/10185728-use-claude-s-personalization-features">Claude’s guide</Guide>
        </Disclosure>
        <Disclosure summary="Make it sound more like you (optional)">
          <p>In your own AI tool, paste an email or two that you wrote and ask it to match the style. First take out names, figures and anything confidential.</p>
          <p className="mt-3">Some plans let ChatGPT or Claude connect to your email, so you can point to a thread instead of pasting it. At work, your employer decides whether you can. Untutorial never connects to your mailbox.</p>
          <div className="flex flex-wrap gap-x-5">
            <Guide href="https://help.openai.com/en/articles/11487775-connected-apps-in-chatgpt">ChatGPT and email</Guide>
            <Guide href="https://support.claude.com/en/articles/10166901-use-google-workspace-connectors">Claude and Gmail</Guide>
          </div>
        </Disclosure>
      </div>
      <p className="mt-4 leading-relaxed text-muted-foreground">AI can still get things wrong, even with good instructions. Read every draft before you send it.</p>
      {/* With events off, an answer would go nowhere, so don't ask. */}
      {analytics.enabled && <Usefulness onRate={(rating) => analytics.track('usefulness_rated', { rating })} />}
    </>
  );
}

const ANSWERS: [Rating, string][] = [['yes', 'Yes'], ['a_little', 'A little'], ['no', 'No']];

function Usefulness({ onRate }: { onRate: (r: Rating) => void }) {
  const [rated, setRated] = useState(false);
  return (
    <section aria-label="Was this useful?" className="mt-6 border-t border-border pt-5">
      {!rated && (
        <>
          <p className="font-semibold">Was this useful?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {ANSWERS.map(([rating, label]) => <button key={rating} type="button" className={secondaryButton} onClick={() => { setRated(true); onRate(rating); }}>{label}</button>)}
          </div>
        </>
      )}
      <p role="status">{rated && 'Thanks for telling us.'}</p>
    </section>
  );
}
