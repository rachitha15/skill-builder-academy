import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Usefulness } from '../analytics';
import { downloadText } from '../clipboard';
import type { Playbook } from '../playbook';
import { PLAYBOOK_FILENAME } from '../playbook';
import { CopyButton, Panel, ScreenHeading, secondaryButton } from './ui';

export function PlaybookExport({ playbook, onCopied, onDownloaded, onUseful }: {
  playbook: Playbook; onCopied: () => void; onDownloaded: () => void; onUseful?: (u: Usefulness) => void;
}) {
  const full = useRef<HTMLDivElement>(null);
  const instruction = useRef<HTMLParagraphElement>(null);
  const [rated, setRated] = useState(false);
  return (
    <>
      <ScreenHeading eyebrow="Yours to keep">Your AI writing playbook</ScreenHeading>
      <p className="-mt-3 mb-5 leading-relaxed text-muted-foreground">
        Use it with ChatGPT, Claude, Copilot or any other tool. It’s built from the choices you made here, so change anything that doesn’t sound like you.
      </p>
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <CopyButton text={playbook.plainText} target={full} label="Copy to clipboard" onCopied={onCopied} />
        <button
          type="button"
          className={cn(secondaryButton, 'w-full self-start')}
          onClick={() => {
            downloadText(playbook.plainText, PLAYBOOK_FILENAME);
            onDownloaded();
          }}
        >
          <Download aria-hidden className="h-4 w-4" /> Download .txt
        </button>
      </div>
      <div ref={full} className="space-y-4" data-testid="playbook">
        <h2 className="text-lg font-bold">{playbook.title}</h2>
        {playbook.sections.map((s) => {
          const isInstruction = s.body === playbook.instruction;
          return (
            <Panel key={s.heading} className={isInstruction ? 'border-primary/40 bg-primary/5' : undefined}>
              <h3 className="mb-2 font-bold">{s.heading}</h3>
              <p ref={isInstruction ? instruction : undefined} className="whitespace-pre-wrap break-words leading-relaxed text-foreground/85">{s.body}</p>
              {isInstruction && <CopyButton className="mt-4" text={playbook.instruction} target={instruction} label="Copy just this part" onCopied={onCopied} />}
            </Panel>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-muted-foreground">Copying and downloading happen on your device. We don’t keep a copy.</p>
      {onUseful && (
        <div className="mt-6" role="group" aria-label="Was this useful?">
          <p className="mb-2 font-semibold" role="status">{rated ? 'Thanks, that helps.' : 'Was this useful?'}</p>
          {!rated && (
            <div className="flex flex-wrap gap-2">
              {([['yes', 'Yes'], ['somewhat', 'Somewhat'], ['no', 'No']] as const).map(([value, label]) => (
                <button key={value} type="button" className={secondaryButton} onClick={() => { onUseful(value); setRated(true); }}>{label}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
