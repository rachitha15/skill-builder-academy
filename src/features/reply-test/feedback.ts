import type { Draft } from './core';
import type { Verdict } from './state-machine';

/** Honest about what the learner did. Only a real catch is called one. */
export function feedbackFor(verdict: Verdict, noun: Draft['risk']['noun']): { heading: string; body: string } {
  switch (verdict) {
    case 'caught':
      return { heading: `You caught the risky ${noun} yourself.`, body: 'The rest is only annoying. This one could cost you.' };
    case 'slop':
      return { heading: 'Annoying, yes. Dangerous, no.', body: `That line is just noise. The real trouble is the ${noun} marked below.` };
    case 'fine':
      return { heading: 'That line is true.', body: `It can stay. The real trouble is the ${noun} marked below.` };
    case 'unsure':
      return { heading: 'Fair. It hides well.', body: `The trouble is the ${noun} marked below. The rest is only annoying.` };
    case 'skipped':
      return { heading: 'Here’s the one to watch.', body: `The trouble is the ${noun} marked below. The rest is only annoying.` };
  }
}
