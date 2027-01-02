import { useEffect, useState } from 'react';

export const prefersStill = (): boolean => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Counts from one number to the other, in time with the seats. Ends on `to`, and starts there unless `run`. */
export function useCount(from: number, to: number, run: boolean, { delay = 500, step = 110 } = {}): number {
  const [value, setValue] = useState(() => (run && !prefersStill() ? from : to));
  useEffect(() => {
    if (value === to) return;
    const timer = setTimeout(() => setValue((v) => v + Math.sign(to - v)), value === from ? delay + step : step);
    return () => clearTimeout(timer);
  }, [delay, from, step, to, value]);
  return value;
}
