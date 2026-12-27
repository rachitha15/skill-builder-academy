import { ArrowRight, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { focusRing, primaryButton } from '@/features/reply-test/components/ui';
import { cn } from '@/lib/utils';
import hero from './intern-hero.webp';
import { ChallengeSection } from './ChallengeSection';
import { LaunchShell } from './LaunchShell';

const STEPS = [
  ['Read your intern’s first draft', 'It’s polite, correct, and far too pleased with itself.'],
  ['Tap what you’d change', 'Shorter? Less corporate? Watch the email change as you tap.'],
  ['See it remember', 'It writes a different email, using the feedback you already gave.'],
  ['Take the instructions with you', 'Copy one card into the AI tool you already use.'],
];

// Self-reported surveys. Keep the wording as narrow as each one's own question.
const FACTS = [
  { figure: '25%', claim: 'of workers who use AI for work messages say their writing now sounds more generic', source: 'Omni Calculator', href: 'https://www.omnicalculator.com/reports/ai-personality-shift' },
  { figure: '70%', claim: 'of people who use AI to communicate say it’s at least somewhat important that the result sounds like them', source: 'Pipedrive (PDF, page 9)', href: 'https://www-cms.pipedriveassets.com/documents/AI-and-Humanity-at-Work.pdf#page=9' },
  { figure: '20%', claim: 'of workers say editing AI’s writing takes about as long as writing it themselves', source: 'Preply', href: 'https://preply.com/en/blog/ai-and-workplace-communication-survey/' },
];

export function LaunchHome() {
  return (
    <LaunchShell>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16 pt-8 sm:px-8 sm:pt-16">
        <div className="grid items-center gap-10 md:grid-cols-[1.15fr_1fr] md:gap-16">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h1 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
              Train your AI intern in 60 seconds
            </h1>
            <p className="mt-4 max-w-prose text-pretty text-lg leading-relaxed text-muted-foreground">
              Stop rewriting AI emails. Give your intern feedback once, and get better first drafts.
            </p>
            <Link to="/reply-test" className={cn(primaryButton, 'mt-6 w-full px-8 text-lg sm:w-auto')}>
              Meet your intern <ArrowRight aria-hidden className="h-5 w-5 shrink-0" />
            </Link>
            <p className="mt-3 text-sm text-muted-foreground">Free. No sign-up, no typing.</p>
          </div>

          <figure className="flex min-w-0 flex-wrap items-center justify-center gap-3">
            <img src={hero} width={489} height={560} alt="A small orange robot in a shirt and tie, proudly holding up a very long email." className="h-48 w-auto shrink-0 sm:h-72" />
            <figcaption className="relative min-w-0 max-w-48 flex-1 basis-24 rounded-lg border border-foreground/20 bg-card px-4 py-3 leading-snug [overflow-wrap:anywhere]">
              <span aria-hidden className="absolute -left-[7px] top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-b border-l border-foreground/20 bg-card" />
              “I hope this email finds you well!”
            </figcaption>
          </figure>
        </div>

        <ChallengeSection />

        <section aria-labelledby="how" className="mt-16 sm:mt-24">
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

        <section aria-labelledby="why" className="mt-16 sm:mt-24">
          <h2 id="why" className="text-2xl font-bold">It’s not just your inbox</h2>
          <ul className="mt-6 grid gap-8 md:grid-cols-3">
            {FACTS.map(({ figure, claim, source, href }) => (
              <li key={figure}>
                <p className="leading-relaxed"><strong className="mr-1 font-display text-2xl text-primary">{figure}</strong> {claim}.</p>
                <a href={href} target="_blank" rel="noopener noreferrer" className={cn('mt-1 inline-flex min-h-11 items-center gap-1.5 rounded text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground', focusRing)}>
                  {source} <ExternalLink aria-hidden className="h-3.5 w-3.5 shrink-0" /><span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted-foreground">From three surveys about messages at work. People described their own habits, so these aren’t figures for all email.</p>
        </section>
      </main>
    </LaunchShell>
  );
}
