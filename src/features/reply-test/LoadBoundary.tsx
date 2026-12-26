import type { ReactNode } from 'react';
import { Component } from 'react';

/** The page is a separate download. If that fails on a weak connection, say so instead of going blank. */
export class LoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center" role="alert">
        <h1 className="text-2xl font-bold">This page didn’t load</h1>
        <p className="max-w-sm text-muted-foreground">Check your connection and try again. If you had already started, your choices are saved in this tab.</p>
        <button type="button" onClick={() => window.location.reload()} className="min-h-12 rounded-md bg-primary px-6 font-bold text-primary-foreground">Reload</button>
        <a href="/" className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4">Go to the homepage</a>
      </main>
    );
  }
}
