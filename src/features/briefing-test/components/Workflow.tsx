import type { RefObject } from 'react';
import { useId, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Choice } from '@/features/reply-test/components/Feedback';
import { InternSays } from '@/features/reply-test/components/Intern';
import { CopyButton, Disclosure, Panel, ScreenHeading, focusRing, secondaryButton } from '@/features/reply-test/components/ui';
import { AFTER, BEFORE } from '../sources';
import type { Field, Fields, Task } from '../workflow';
import { BLANKS, FIELDS, FIELD_LABELS, FIELD_MAX, PRESETS, STARTER_FILES, STARTER_PASTE, STARTER_PROMPT, STARTER_UPDATE, TASKS, fileHref } from '../workflow';

const box = cn('block w-full resize-none rounded-md border border-foreground/40 bg-background px-3 py-2.5 text-base leading-snug text-foreground placeholder:text-muted-foreground [field-sizing:content]', focusRing);

export function Workflow({ task, fields, text, target, onTask, onEdit, onUse, onFeedback }: {
  task: Task | null; fields: Fields | null; text: string; target: RefObject<HTMLDivElement>;
  onTask: (t: Task) => void; onEdit: (f: Field, value: string) => void; onUse: (what: string) => void; onFeedback: () => void;
}) {
  return (
    <>
      <ScreenHeading>Now use it on your own work</ScreenHeading>
      <InternSays pose="helpful" cheer={!task}>{task ? 'I’ve filled this in to get you started. Change anything that isn’t you.' : 'Which of these do you do again and again?'}</InternSays>
      <div id="task" role="group" aria-label="Choose a task" className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2 sm:grid-cols-3">
        {TASKS.map((t) => <Choice key={t} on={task === t} onClick={() => onTask(t)}>{PRESETS[t].label}</Choice>)}
      </div>

      {task && fields && (
        <>
          <Panel key={task} aria-label="Your workflow" className="drop-in border-primary">
            <h2 className="mb-4 text-xl font-bold">Your workflow: {PRESETS[task].label.toLowerCase()}</h2>
            <div className="space-y-4">{FIELDS.map((f) => <Edit key={f} field={f} value={fields[f]} onChange={(v) => onEdit(f, v)} />)}</div>
            <div className="mt-5 border-t border-border pt-4 leading-relaxed">
              <h3 className="text-sm font-semibold text-primary">Already in your card</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li>{PRESETS[task].changed}</li>
                <li>{PRESETS[task].recommend}</li>
                <li>Evidence beside each important claim</li>
                <li>What’s missing, out of date or uncertain</li>
                <li>When there’s an update: add it, and run the same workflow again</li>
              </ul>
            </div>
          </Panel>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">What you type stays in this tab. Untutorial never receives it.</p>
          <div className="mt-4">
            <Disclosure summary="See the text you’ll copy">
              <div ref={target} data-testid="workflow" className="leading-relaxed [overflow-wrap:anywhere]"><Lines text={text} /></div>
            </Disclosure>
          </div>

          <section aria-labelledby="use" className="mt-8">
            <h2 id="use" className="text-xl font-bold">Use it in ChatGPT or Claude</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 leading-relaxed">
              <li>Start a new chat and attach your sources. No files? Paste the text instead.</li>
              <li>Paste your workflow and send it.</li>
              <li>Open the lines it points to, and do your own check.</li>
              <li>When something changes, add it to the same chat and say “Update”.</li>
            </ol>
            <p className="mt-4 rounded-lg border border-secondary/60 px-4 py-3 leading-relaxed"><strong>Before you share anything:</strong> use only what your employer allows. Leave out customer details, personal information and anything confidential.</p>
          </section>
        </>
      )}

      <div className="mt-6"><Disclosure summary="Practise first with Pip’s files"><Starter onUse={onUse} /></Disclosure></div>
      {task && <Feedback onSent={onFeedback} />}
    </>
  );
}

/** Real blocks, so selecting the text by hand keeps its line breaks. */
const Lines = ({ text }: { text: string }) => text.split('\n').map((line, i) => (
  <p key={i} className={cn(!line && 'h-3', line && line === line.toUpperCase() && 'text-sm font-bold text-primary')}>{line}</p>
));

function Edit({ field, value, onChange }: { field: Field; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-primary">{FIELD_LABELS[field]}</label>
      <textarea id={id} rows={field.startsWith('source') ? 1 : 2} maxLength={FIELD_MAX} value={value} placeholder={BLANKS[field] && `For example: ${BLANKS[field]}`} onChange={(e) => onChange(e.target.value)} className={cn(box, 'min-h-11')} />
    </div>
  );
}

function Starter({ onUse }: { onUse: (what: string) => void }) {
  const prompt = useRef<HTMLDivElement>(null);
  const pasted = useRef<HTMLDivElement>(null);
  const update = useRef<HTMLDivElement>(null);
  const text = 'max-h-48 overflow-y-auto rounded-md border border-border px-3 py-2 text-sm leading-relaxed [overflow-wrap:anywhere]';
  return (
    <div className="space-y-6 leading-relaxed">
      <p>Try the same event in your own AI chat. The files are made up, so they’re safe to share.</p>
      <div>
        <h3 className="font-semibold">1. Get the first two files and the prompt</h3>
        <div className="mt-2 flex flex-wrap gap-2">{STARTER_FILES.slice(0, 2).map((f) => <FileLink key={f.id} file={f} onUse={onUse} />)}</div>
        <div ref={prompt} tabIndex={0} role="group" aria-label="Prompt" className={cn(text, 'my-3', focusRing)}><Lines text={STARTER_PROMPT} /></div>
        <CopyButton text={STARTER_PROMPT} target={prompt} label="Copy the prompt" onCopied={() => onUse('prompt')} />
        <details className="mt-3">
          <summary className={cn('inline-flex min-h-11 cursor-pointer items-center rounded underline underline-offset-4', focusRing)}>Can’t attach files?</summary>
          <p className="mb-2">Copy this instead. It has the prompt and both files as text.</p>
          <div ref={pasted} tabIndex={0} role="group" aria-label="Prompt with both files" className={cn(text, 'mb-3', focusRing)}><Lines text={STARTER_PASTE} /></div>
          <CopyButton text={STARTER_PASTE} target={pasted} label="Copy it all as text" onCopied={() => onUse('pasted')} />
        </details>
      </div>
      <div>
        <h3 className="font-semibold">2. Add the late update to the same chat</h3>
        <p className="mt-1">Attach the file and say “Update”, or paste the text.</p>
        <div className="mt-2"><FileLink file={STARTER_FILES[2]} onUse={onUse} /></div>
        <div ref={update} className={cn(text, 'my-3')}><Lines text={STARTER_UPDATE} /></div>
        <CopyButton text={STARTER_UPDATE} target={update} label="Copy the update" onCopied={() => onUse('pasted-update')} />
      </div>
      <div>
        <h3 className="font-semibold">3. Check its work</h3>
        <p className="mt-1">You’re looking for {BEFORE.confirmed} confirmed and wait, then {AFTER.confirmed} confirmed and ready, with {AFTER.left} places left. If your AI says something else, open the lines it points to and find where it went wrong.</p>
      </div>
    </div>
  );
}
const FileLink = ({ file, onUse }: { file: (typeof STARTER_FILES)[number]; onUse: (what: string) => void }) => (
  <a href={fileHref(file)} download={file.name} onClick={() => onUse(file.id)} className={secondaryButton}><Download aria-hidden className="h-4 w-4 shrink-0" /> {file.name}</a>
);

/** Nothing here can store a free-text answer yet, so it says so and lets the learner pass it on. See docs/briefing-test/README.md. */
function Feedback({ onSent }: { onSent: () => void }) {
  const id = useId();
  const [text, setText] = useState('');
  const answer = useRef<HTMLDivElement>(null);
  return (
    <section className="mt-8 border-t border-border pt-6">
      <label htmlFor={id} className="block font-semibold">What would you actually use this workflow for? <span className="font-normal text-muted-foreground">(optional)</span></label>
      <textarea id={id} rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} aria-describedby={`${id}-note`} className={cn(box, 'mt-2')} />
      <p id={`${id}-note`} className="mb-3 mt-1.5 text-sm leading-relaxed text-muted-foreground">This preview doesn’t save your answer. Copy it and send it to Rachitha, without names or work details.</p>
      <div ref={answer} className="sr-only">{text.trim()}</div>
      {text.trim() && <CopyButton quiet text={text.trim()} target={answer} label="Copy my answer" onCopied={onSent} />}
    </section>
  );
}
