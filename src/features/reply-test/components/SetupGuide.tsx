import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WORKFLOW_PROMPT } from '../core';
import { ChoiceCard, CopyButton, Disclosure, Panel, ScreenHeading, focusRing } from './ui';

type Tool = 'chatgpt' | 'claude';

const Guide = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={cn('inline-flex min-h-11 items-center gap-1.5 rounded text-sm text-foreground underline underline-offset-4', focusRing)}>
    {children} <ExternalLink aria-hidden className="h-3.5 w-3.5 shrink-0" /><span className="sr-only">(opens in a new tab)</span>
  </a>
);

export function SetupGuide({ instructions, starter, onCopied, onOpenStyle }: { instructions: string; starter: boolean; onCopied: () => void; onOpenStyle: () => void }) {
  const [tool, setTool] = useState<Tool>('chatgpt');
  const saved = useRef<HTMLParagraphElement>(null);
  const workflow = useRef<HTMLParagraphElement>(null);
  const chatgpt = tool === 'chatgpt';
  return (
    <>
      <ScreenHeading eyebrow="Optional">Use it on your real email</ScreenHeading>
      <p className="-mt-2 mb-5 leading-relaxed text-muted-foreground">This happens in your own AI account. Untutorial never connects to your email.</p>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Which one do you use?</legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
          <ChoiceCard compact name="tool" value="chatgpt" checked={chatgpt} onChange={() => setTool('chatgpt')} label="ChatGPT" />
          <ChoiceCard compact name="tool" value="claude" checked={!chatgpt} onChange={() => setTool('claude')} label="Claude" />
        </div>
      </fieldset>

      <ol className="mt-7 space-y-8">
        <Step n={1} title="Save your instructions once">
          <p>
            {chatgpt
              ? 'Open Settings, then Personalization, and paste them into Custom instructions. To keep them to work only, use a project’s instructions instead.'
              : 'Open Settings, find your account’s Instructions, and paste them there. To keep them to work only, use a project’s instructions instead.'}
          </p>
          <p className="mt-2">
            They do the same job as your prompt, but you save them once. After that, you only give the details of each email.
            {starter && ' You haven’t picked a style yet, so these are starter instructions: direct, casual and brief.'}
          </p>
          <div className="mt-3">
            <Disclosure summary="Read them first"><p ref={saved} className="whitespace-pre-line text-sm leading-relaxed">{instructions}</p></Disclosure>
          </div>
          <CopyButton className="mt-3" text={instructions} target={saved} label={starter ? 'Copy the starter instructions' : 'Copy my standing instructions'} />
          <button type="button" onClick={onOpenStyle} className={cn('mt-1 inline-flex min-h-11 items-center rounded text-left text-sm underline underline-offset-4', focusRing)}>{starter ? 'Pick my style first' : 'Change my style'}</button>
          <br />
          {chatgpt
            ? <Guide href="https://help.openai.com/en/articles/8096356-chatgpt-custom-instructions">ChatGPT’s guide to custom instructions</Guide>
            : <Guide href="https://support.claude.com/en/articles/10185728-use-claude-s-personalization-features">Claude’s guide to personal instructions</Guide>}
        </Step>
        <Step n={2} title="Connect your email, if you’re allowed to">
          <p>
            {chatgpt
              ? 'ChatGPT can connect to Gmail or Outlook on some plans. At work, your organization decides whether you can.'
              : 'Claude can connect to Gmail, and has a separate connector for Microsoft 365. At work, your organization decides whether you can.'}
          </p>
          <p className="mt-2">Can’t connect? Skip this step and paste a cleaned-up copy of the thread instead.</p>
          {chatgpt
            ? <Guide href="https://help.openai.com/en/articles/11487775-connected-apps-in-chatgpt">ChatGPT’s guide to connected apps</Guide>
            : <Guide href="https://support.claude.com/en/articles/10166901-use-google-workspace-connectors">Claude’s guide to Google connectors</Guide>}
        </Step>
        <Step n={3} title="Ask for a draft">
          <Panel><p ref={workflow} data-testid="workflow" className="whitespace-pre-line [overflow-wrap:anywhere]">{WORKFLOW_PROMPT}</p></Panel>
          <CopyButton className="mt-3" text={WORKFLOW_PROMPT} target={workflow} label="Copy this request" onCopied={onCopied} />
          <p className="mt-3">Not connected? Paste the thread and fill in To, Goal, Context and Constraints instead.</p>
          <p className="mt-3">Read the draft against what you know, then send it yourself. If the tool can send email, keep it asking for your approval.</p>
        </Step>
      </ol>

      <section aria-labelledby="privacy" className="mt-8 border-l-4 border-secondary pl-4">
        <h2 id="privacy" className="font-bold">Before you paste or connect anything</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed text-muted-foreground">
          <li>Use only the tools and accounts your employer has approved for work.</li>
          <li>Take out names, personal data and anything confidential before you paste.</li>
          <li>Never type a work password into a site or a chat to make this work.</li>
        </ul>
      </section>
    </>
  );
}

const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => (
  <li>
    <h2 className="flex gap-2.5 text-lg font-bold"><span aria-hidden className="text-primary">{n}</span> {title}</h2>
    <div className="mt-2 leading-relaxed text-foreground/90">{children}</div>
  </li>
);
