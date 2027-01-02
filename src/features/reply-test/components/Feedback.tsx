import type { RefObject } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Preference } from '../core';
import { AS_IS_TEXT, PREFERENCES, PREFERENCE_TEXT, REPORT, changedWords, combinationOf, wordCount } from '../core';
import type { TestState } from '../state-machine';
import { isFull } from '../state-machine';
import { EmailDraft, highlight } from './Email';
import { InternSays } from './Intern';
import { Disclosure, focusRing } from './ui';

const FULL = 'Two notes is my limit! Take one off to swap it.';
/** With a rewrite on screen, "this version" would mean the rewrite. */
const PREFER_FIRST = 'I prefer the first draft';

const SCROLL_MS = 500;
/** Longer than the gap between two quick taps. */
const PAUSE_MS = 600;

/**
 * On a short screen the draft starts behind the action bar, so a tap would seem to do
 * nothing. Once the learner pauses, scrolls just far enough to show the change. The choices
 * ignore the pointer while they move, so a tap can't land on the wrong one.
 */
function useReveal(says: RefObject<HTMLElement>, choices: RefObject<HTMLElement>, draft: RefObject<HTMLElement>, bar: RefObject<HTMLElement>, key: string) {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const cancel = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (choices.current) choices.current.style.pointerEvents = '';
  };
  const scroll = (by: number) => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (choices.current) choices.current.style.pointerEvents = 'none';
    timers.current.push(setTimeout(cancel, SCROLL_MS));
    window.scrollBy({ top: by, behavior: still ? 'auto' : 'smooth' });
  };

  const shown = useRef(key);
  useEffect(() => {
    if (shown.current === key) return;
    shown.current = key;
    cancel();
    timers.current.push(setTimeout(() => {
      const card = draft.current;
      if (!card || !bar.current) return;
      const limit = getComputedStyle(bar.current).position === 'sticky' ? bar.current.getBoundingClientRect().top : window.innerHeight;
      const mark = card.querySelector('mark')?.getClientRects()[0];
      const top = card.getBoundingClientRect().top;
      // The first changed line and a little after it, or the first lines of the email.
      const by = Math.min((mark ? mark.bottom + 64 : top + 200) - limit, top - 12);
      if (by > 0) scroll(by);
    }, PAUSE_MS));
    // Everything else it reads is a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => cancel, []);

  /** Brings back what the intern says, if an earlier scroll hid it. */
  return () => {
    cancel();
    const top = says.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) scroll(top - 12);
  };
}

export function Feedback({ state, onToggle, onAsIs, bar }: { state: TestState; onToggle: (p: Preference) => void; onAsIs: () => void; bar: RefObject<HTMLElement> }) {
  const { preferences, asIs } = state;
  const [refused, setRefused] = useState(false);
  const key = combinationOf(preferences);
  const original = REPORT.drafts.none;
  const text = REPORT.drafts[key];
  const rewritten = text !== original;
  const pieces = useMemo(() => {
    if (!rewritten) return undefined;
    // A lone joining word is new only because the words around it went.
    const all = changedWords(original, text).map((p) => (/^(?:an?|the|and|but|so|to)$/i.test(p.text.trim()) ? { ...p, changed: false } : p));
    // When the padding is simply cut, marking the one or two joining words would point at nothing.
    return wordCount(all.filter((p) => p.changed).map((p) => p.text).join(' ')) > 3 ? all : undefined;
  }, [original, rewritten, text]);
  const draft = useRef<HTMLDivElement>(null);
  const says = useRef<HTMLDivElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  const showSays = useReveal(says, choices, draft, bar, key);
  const words = refused ? FULL
    : asIs ? 'Thank you! I’ll keep this style.'
    : preferences.length ? `Got it: ${preferences.map((p) => PREFERENCE_TEXT[p].noted).join(', ')}.`
    : 'Pick up to two.';

  const pick = (p: Preference) => {
    const tooMany = isFull(state) && !preferences.includes(p);
    setRefused(tooMany);
    if (tooMany) showSays();
    else onToggle(p);
  };

  return (
    <>
      <div ref={says}><InternSays small question="What would you change before sending this?" pose={asIs ? 'proud' : preferences.length && !refused ? 'helpful' : 'confused'} moment={`${key}:${refused}`}>{words}</InternSays></div>
      <div ref={choices} role="group" aria-label="Your feedback. Pick up to two." className="mb-5">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2 sm:grid-cols-2">
          {PREFERENCES.map((p) => <Choice key={p} on={preferences.includes(p)} dim={isFull(state)} onClick={() => pick(p)}>{PREFERENCE_TEXT[p].label}</Choice>)}
        </div>
        <Choice className="mt-2 w-full" on={asIs} onClick={() => { setRefused(false); onAsIs(); }}>{rewritten ? PREFER_FIRST : AS_IS_TEXT.label}</Choice>
      </div>
      <div ref={draft}><EmailDraft testId="draft" title={rewritten ? 'New draft' : 'Your intern’s draft'} text={text} before={rewritten ? wordCount(original) : undefined} pieces={pieces} /></div>
      {rewritten && (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-muted-foreground">{pieces ? <><mark className={highlight}>Marked</mark> words are new or moved.</> : 'The padding is gone.'} The facts are the same.</p>
          <Disclosure summary="See the first draft again"><p className="whitespace-pre-line leading-relaxed text-foreground/85">{original}</p></Disclosure>
        </div>
      )}
    </>
  );
}

export function Choice({ on, dim, onClick, children, className }: { on: boolean; dim?: boolean; onClick: () => void; children: string; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'flex min-h-12 items-center gap-2 rounded-md border bg-card px-2.5 py-2 text-left text-sm min-[360px]:gap-2.5 min-[360px]:px-3 min-[360px]:text-[0.9375rem] font-semibold leading-snug transition-colors',
        on ? 'border-primary bg-primary/15 forced-colors:border-[Highlight]' : 'border-foreground/25 hover:border-foreground/50',
        dim && !on && 'text-muted-foreground',
        focusRing,
        className,
      )}
    >
      <span aria-hidden className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded border-2', on ? 'border-primary bg-primary text-primary-foreground forced-color-adjust-none forced-colors:bg-[Highlight]' : 'border-muted-foreground')}>
        {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </button>
  );
}
