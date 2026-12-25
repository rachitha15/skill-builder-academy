import type { DecisionId, EditExplanation, ReplyContent, ScenarioType, ToneId } from './core';
import { STYLE_PATTERNS, STYLE_TAGS } from './core';

export const PLAYBOOK_FILENAME = 'My-AI-Writing-Playbook.txt';

export interface PlaybookInput {
  toneId: ToneId;
  preferProse: boolean;
  decisionId: DecisionId;
  decisionLabel: string;
  scenarioType: ScenarioType;
  reply: ReplyContent;
  /** Lesson from the first round, when this playbook follows a second one. */
  earlierLesson?: string;
}
export interface Playbook {
  title: string;
  sections: { heading: string; body: string }[];
  /** The part to paste into another AI tool. */
  instruction: string;
  plainText: string;
}

export const TONES: Record<ToneId, { label: string; hint: string; rule: string; draft: string }> = {
  direct_professional: {
    label: 'Direct and professional',
    hint: 'Answer first, short sentences',
    rule: 'Direct and professional. Answer first, then short, natural paragraphs.',
    draft: 'Draft in direct, professional language: answer first, in short, natural paragraphs.',
  },
  warm_conversational: {
    label: 'Warm and conversational',
    hint: 'Friendly, still brief',
    rule: 'Warm and conversational. Friendly and brief, with empathy where the moment calls for it.',
    draft: 'Draft in a warm, conversational voice: friendly and brief, with empathy only where the moment calls for it.',
  },
  formal_precise: {
    label: 'Formal and precise',
    hint: 'Full sentences, exact terms',
    rule: 'Formal and precise. Full sentences, exact terms and times, no decorative courtesy.',
    draft: 'Draft in formal, precise language: full sentences, exact terms and times, and no decorative courtesy.',
  },
};

const SCENARIO_LABELS: Record<ScenarioType, string> = {
  manager_update: 'an update to a manager',
  customer_followup: 'a follow-up to a customer',
  cross_team_handoff: 'a handover to another team',
  request_for_help: 'a request for help',
};

function exampleEdit(changes: EditExplanation[]): string {
  const paired = changes.find((c) => c.before && c.after);
  if (paired) return `Before: “${paired.before}”\nAfter: “${paired.after}”\nWhy: ${paired.why}`;
  const removed = changes.find((c) => c.before);
  const added = changes.find((c) => c.after);
  return [
    removed && `Removed: “${removed.before}”\nWhy: ${removed.why}`,
    added && `Added: “${added.after}”\nWhy: ${added.why}`,
  ].filter(Boolean).join('\n');
}

export function buildInstruction(toneId: ToneId, preferProse: boolean): string {
  const lists = preferProse
    ? 'Use prose unless the reader truly needs a list to scan or act.'
    : 'Use a short list when the reader has separate items to scan or act on.';
  const habits = STYLE_TAGS.map((id) => STYLE_PATTERNS[id].rule).join('; ');
  return [
    'Help me write a reply to a work message. I will give you the message and my source facts.',
    '1. Work out what the recipient needs. Use only my facts, and list anything that is unknown.',
    '2. Suggest one improvement or option I may have missed, and say when it would help.',
    '3. If a choice of mine would change the outcome or commit me to something, ask me one short question and wait for my answer before drafting. If nothing depends on me, go ahead.',
    `4. ${TONES[toneId].draft} ${lists} Keep every fact and next step the recipient needs.`,
    '5. Do not invent deadlines, amounts, approvals or finished actions. Keep unknowns visible. Promise only what I control: a time for an update is not a delivery date.',
    `6. Check the draft for these habits and fix them only where they hurt clarity: ${habits}. Sincere thanks, a real apology, a useful list or a necessary technical word can stay.`,
    '7. Give me the reply, then list any remaining assumption separately. Do not send anything.',
  ].join('\n');
}

/** Pure and deterministic: no model call, and nothing inferred beyond explicit choices. */
export function buildPlaybook(input: PlaybookInput): Playbook {
  const { toneId, preferProse, reply, scenarioType, decisionId, decisionLabel, earlierLesson } = input;
  const title = 'My AI writing playbook: work emails';
  const instruction = buildInstruction(toneId, preferProse);
  const lessons = earlierLesson && earlierLesson !== reply.transferLesson ? [earlierLesson, reply.transferLesson] : [reply.transferLesson];
  const sections = [
    {
      heading: 'How I want to sound',
      body: [
        `- ${TONES[toneId].rule}`,
        preferProse ? '- Prose by default. A list only when the reader needs one to scan or act.' : '- Short lists are fine when there are separate items to scan or act on.',
        '- For work emails. These are starting rules from a short practice exercise, so edit them as you use them.',
      ].join('\n'),
    },
    {
      heading: 'Three steps for every reply',
      body: [
        '1. Improve the substance. Start with what the recipient needs and the facts I have. Ask AI for one useful option beyond my first idea.',
        '2. Decide. I make the calls that change the result or commit me to something. Missing information stays marked as missing.',
        '3. Polish the writing. Keep the answer and the next step. Cut what only decorates.',
      ].join('\n'),
    },
    {
      heading: 'Paste this into your AI tool',
      body: instruction,
    },
    {
      heading: 'Before I send',
      body: [
        '[ ] Can the recipient tell what to do, or what happens next?',
        '[ ] Is every fact true, and is every unknown marked as unknown?',
        '[ ] Can I keep each promise myself, without relying on someone else?',
        '[ ] Is there anything they need that I left out?',
        '[ ] Would I say this out loud? Is it as long as it needs to be, and no longer?',
      ].join('\n'),
    },
    {
      heading: 'Eight habits to look for',
      body: [
        ...STYLE_TAGS.map((id) => `- ${STYLE_PATTERNS[id].label}: ${STYLE_PATTERNS[id].principle}`),
        'None of these prove that AI wrote something. People use them too. Fix them where they get in the reader’s way.',
      ].join('\n'),
    },
    {
      heading: 'What I practised',
      body: [
        `From a fictional example: ${SCENARIO_LABELS[scenarioType]}.`,
        `My decision: ${decisionId === 'unsure' ? 'I wasn’t sure, so I kept the choice open.' : decisionLabel}`,
        exampleEdit(reply.changes),
        ...lessons.map((l) => `${lessons.length > 1 ? 'Lesson' : 'My lesson'}: ${l}`),
      ].join('\n'),
    },
  ];
  const plainText = [
    title,
    '='.repeat(title.length),
    '',
    ...sections.flatMap((s) => [s.heading.toUpperCase(), s.body, '']),
    'Made with the Reply Test on Untutorial (untutorial.in/reply-test).',
    '',
  ].join('\n');
  return { title, sections, instruction, plainText };
}
