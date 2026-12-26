import type { RefObject } from 'react';
import { useEffect } from 'react';

/** Keeps keyboard focus from landing behind the sticky action bar. */
export function useStickyBarClearance(bar: RefObject<HTMLElement>): void {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.scrollPaddingBottom;
    const reveal = (event: FocusEvent) => {
      const el = event.target as HTMLElement;
      // Text boxes count as focus-visible even on a tap, and can be taller than the screen.
      // The browser already keeps their cursor in view.
      if (el instanceof HTMLTextAreaElement) return;
      const node = bar.current;
      if (!node || node.contains(el) || !el.matches?.(':focus-visible') || getComputedStyle(node).position !== 'sticky') return;
      root.style.scrollPaddingBottom = `${node.offsetHeight + 12}px`;
      if (el.getBoundingClientRect().bottom > node.getBoundingClientRect().top - 6) el.scrollIntoView({ block: 'nearest' });
    };
    document.addEventListener('focusin', reveal);
    return () => {
      document.removeEventListener('focusin', reveal);
      root.style.scrollPaddingBottom = previous;
    };
  }, [bar]);
}
