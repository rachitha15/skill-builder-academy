import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { prefersStill } from './motion';

/** What a choice gets in return. Announced, and scrolled clear of the action bar if it lands behind it. */
export function Reply({ children }: { children: string | null | undefined }) {
  const line = useRef<HTMLParagraphElement>(null);
  const shown = useRef(children);
  useEffect(() => {
    if (shown.current === children) return;
    shown.current = children;
    if (children) line.current?.scrollIntoView?.({ block: 'nearest', behavior: prefersStill() ? 'auto' : 'smooth' });
  }, [children]);
  return <p ref={line} role="status" data-testid="reply" className={cn('scroll-mb-28 leading-relaxed', children && 'mt-3')}>{children}</p>;
}
