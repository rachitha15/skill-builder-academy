import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { withSource } from '@/features/challenge/counts';
import { focusRing } from '@/features/reply-test/components/ui';
import { cn } from '@/lib/utils';

export function LaunchShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <nav aria-label="Site" className="border-b border-border/50">
        <div className="mx-auto max-w-5xl px-5 py-2 sm:px-8">
          <Link to={withSource('/')} aria-label="Untutorial home" className={cn('inline-flex min-h-11 items-center rounded font-display text-lg font-bold text-foreground', focusRing)}>
            un<span className="text-primary">tutorial</span>
          </Link>
        </div>
      </nav>
      {children}
      <footer className="border-t border-border/50">
        <p className="mx-auto max-w-5xl px-5 py-4 text-sm text-muted-foreground sm:px-8">
          Built by{' '}
          <a href="https://rachithasuresh.com" target="_blank" rel="noopener noreferrer" className={cn('inline-flex min-h-11 items-center rounded underline underline-offset-4 hover:text-foreground', focusRing)}>
            Rachitha
          </a>
        </p>
      </footer>
    </div>
  );
}
