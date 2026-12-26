import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { primaryButton } from '@/features/reply-test/components/ui';
import { CHALLENGE } from '@/features/reply-test/core';
import { cn } from '@/lib/utils';
import { LaunchShell } from './LaunchShell';

const STEPS = [
  ['Find the line that could get you into trouble', 'One tap. Some of the draft is only annoying. One line isn’t.'],
  ['Fix the brief', 'Say what you actually need, and see how the reply changes.'],
  ['Take the prompt', 'Copy it into the AI tool you already use.'],
];

export function LaunchHome() {
  return (
    <LaunchShell>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16 pt-10 sm:px-8 sm:pt-20">
        <div className="grid items-center gap-12 md:grid-cols-[1.1fr_1fr] md:gap-16">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="mb-3 font-semibold text-primary">The Reply Test</p>
            <h1 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
              AI wrote your email. Would you send it?
            </h1>
            <p className="mt-5 max-w-prose text-pretty text-lg leading-relaxed text-muted-foreground">
              One polished draft. One line that could get you into trouble. Find it, fix the brief, and keep a prompt you can use today.
            </p>
            <Link to="/reply-test" className={cn(primaryButton, 'mt-8 w-full px-8 text-lg sm:w-auto')}>
              Try the Reply Test <ArrowRight aria-hidden className="h-5 w-5 shrink-0" />
            </Link>
            <p className="mt-3 text-sm text-muted-foreground">Free. No sign-up, no typing.</p>
          </div>

          {/* Unmarked on purpose: finding the problem is the test. */}
          <figure className="min-w-0 rounded-lg border border-border bg-card p-5 sm:p-6">
            <figcaption className="text-sm text-muted-foreground">Your manager asks:</figcaption>
            <p className="mt-1 text-lg leading-relaxed">“{CHALLENGE.incoming}”</p>
            <div className="mt-5 border-t border-border pt-5">
              <p className="text-sm text-muted-foreground">AI suggests:</p>
              <div className="mt-2 space-y-2 leading-relaxed">
                {CHALLENGE.draft.lines.map((line) => (
                  <p key={line.id}>{line.label && <>• <strong>{line.label}:</strong> </>}{line.text}</p>
                ))}
              </div>
            </div>
          </figure>
        </div>

        <section aria-labelledby="how" className="mt-20 sm:mt-28">
          <h2 id="how" className="text-2xl font-bold">What you’ll do</h2>
          <ol className="mt-6 divide-y divide-border border-y border-border">
            {STEPS.map(([title, detail], i) => (
              <li key={title} className="grid grid-cols-[2rem_1fr] gap-x-3 py-5 md:grid-cols-[2rem_1fr_1.2fr]">
                <span aria-hidden className="font-display font-bold text-primary">{i + 1}</span>
                <h3 className="font-semibold">{title}</h3>
                <p className="col-start-2 mt-1 leading-relaxed text-muted-foreground md:col-start-3 md:mt-0">{detail}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </LaunchShell>
  );
}
