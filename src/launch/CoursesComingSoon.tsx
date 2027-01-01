import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { withSource } from '@/features/challenge/counts';
import { primaryButton } from '@/features/reply-test/components/ui';
import { cn } from '@/lib/utils';
import { LaunchShell } from './LaunchShell';

/** Only reads the two course keys. The full site needs them unchanged when it comes back. */
export function hasSavedCourse(): boolean {
  return ['untutorial-progress', 'untutorial-lenny-progress'].some((key) => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
      // The full site saves an empty record for every visitor, so look for real progress.
      return Boolean(saved?.selectedTopic) || (saved?.modules ?? []).some((m: { status?: string }) => m.status !== 'locked');
    } catch {
      return false;
    }
  });
}

export function CoursesComingSoon() {
  return (
    <LaunchShell>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 py-16 sm:px-8">
        <h1 className="text-balance text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Courses are coming soon</h1>
        <p className="mt-5 max-w-prose text-pretty text-lg leading-relaxed text-muted-foreground">
          They’re closed for now. While you’re here, join my 90-day AI challenge: short challenges for working professionals, and the first takes about a minute.
        </p>
        {hasSavedCourse() && (
          <p className="mt-5 max-w-prose border-l-2 border-primary pl-4 leading-relaxed">
            Already started a course? Your progress is still saved in this browser. It stays there unless you clear this site’s data.
          </p>
        )}
        <div className="mt-8">
          <Link to={withSource('/')} className={cn(primaryButton, 'w-full px-8 text-lg sm:w-auto')}>
            Join the challenge <ArrowRight aria-hidden className="h-5 w-5 shrink-0" />
          </Link>
          <p className="mt-3 text-sm text-muted-foreground">Free. It takes an email address and no password.</p>
        </div>
      </main>
    </LaunchShell>
  );
}
