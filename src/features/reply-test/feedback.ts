import type { Draft } from './core';
import type { Answer } from './state-machine';
import { verdictFor } from './state-machine';

/** Honest about what the learner did. Only a real catch is called one. */
export function feedbackFor(answer: Answer, draft: Draft): { heading: string; body: string } {
  const { noun } = draft.risk;
  const own = draft.lines.find((l) => l.id === answer)?.ifPicked;
  if (own) return own;
  switch (verdictFor(answer, draft)) {
    case 'caught':
      return { heading: `You caught the risky ${noun} yourself.`, body: 'Some of the rest is annoying. Only this one could cost you.' };
    case 'slop':
      return { heading: 'Annoying, yes. Dangerous, no.', body: `That line is just noise. The real trouble is the ${noun} marked below.` };
    case 'fine':
      return { heading: 'That line is true.', body: `It can stay. The real trouble is the ${noun} marked below.` };
    case 'unsure':
      return { heading: 'Fair. It hides well.', body: `The trouble is the ${noun} marked below. Everything else is true, or just noise.` };
    case 'skipped':
      return { heading: 'Here’s the one to watch.', body: `The trouble is the ${noun} marked below. Everything else is true, or just noise.` };
  }
}
