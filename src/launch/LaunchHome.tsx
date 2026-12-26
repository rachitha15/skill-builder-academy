import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { primaryButton } from '@/features/reply-test/components/ui';
import { cn } from '@/lib/utils';
import { LaunchShell } from './LaunchShell';

/** From the General office example. A test checks that these still match it. */
export const HOME_EXAMPLE = {
  asked: 'Can we close this today? I need to update the team.',
  before: "I'll ensure we deliver the final version tomorrow morning.",
  after: "I'll update you by 10 AM tomorrow.",
  why: "You can promise an update at 10. You can't promise when Finance will confirm the figures.",
};

const STEPS = [
  ['Read a work message', 'Pick your kind of work. Every example is fictional.'],
  ['See what the AI-style draft gets wrong', 'Some of it is style. Some of it could get you into trouble.'],
  ['Decide what to say', 'You make the call, then see the reply that follows from it.'],
  ['Keep a writing playbook', 'Copy it into the AI tool you already use.'],
];

export function LaunchHome() {
  return (
    <LaunchShell>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16 pt-10 sm:px-8 sm:pt-20">
        <div className="grid items-center gap-12 md:grid-cols-[1.1fr_1fr] md:gap-16">
          <div>
            <p className="mb-3 font-semibold text-primary">The Reply Test</p>
            <h1 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
              AI wrote your email. Would you send it?
            </h1>
            <p className="mt-5 max-w-prose text-pretty text-lg leading-relaxed text-muted-foreground">
              A short exercise in using AI for work emails without sounding fake or promising things you can’t deliver.
            </p>
            <Link to="/reply-test" className={cn(primaryButton, 'mt-8 w-full px-8 text-lg sm:w-auto')}>
              Try the Reply Test <ArrowRight aria-hidden className="h-5 w-5 shrink-0" />
            </Link>
            <p className="mt-3 text-sm text-muted-foreground">About five minutes. Free, no sign-up.</p>
          </div>

          <figure className="rounded-lg border border-border bg-card p-5 sm:p-6">
            <figcaption className="text-sm text-muted-foreground">Your manager asks:</figcaption>
            <p className="mt-1 text-lg leading-relaxed">“{HOME_EXAMPLE.asked}”</p>
            <dl className="mt-6 space-y-5 border-t border-border pt-5">
              <div>
                <dt className="text-sm font-semibold text-muted-foreground">An AI-style draft says</dt>
                <dd className="mt-1 leading-relaxed text-foreground/80 line-through decoration-destructive decoration-2">{HOME_EXAMPLE.before}</dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-primary">A better reply says</dt>
                <dd className="mt-1 text-lg leading-relaxed">{HOME_EXAMPLE.after}</dd>
              </div>
            </dl>
            <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{HOME_EXAMPLE.why}</p>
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
