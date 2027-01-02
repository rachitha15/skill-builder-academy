import type { Source } from './sources';
import { GROUPS, MESSAGE, NEEDED, REVIEW, TRACKER } from './sources';

export const TASKS = ['meeting', 'weekly', 'report', 'planning', 'past', 'other'] as const;
export type Task = (typeof TASKS)[number];

/** The parts a learner can edit. */
export const FIELDS = ['goal', 'source1', 'source2', 'source3', 'rule', 'check'] as const;
export type Field = (typeof FIELDS)[number];
export type Fields = Record<Field, string>;
export const FIELD_MAX = 240;
export const FIELD_LABELS: Record<Field, string> = {
  goal: 'What I need to decide', source1: 'Source 1', source2: 'Source 2', source3: 'Source 3 (optional)', rule: 'My rule for deciding', check: 'What I’ll check myself',
};
/** Stands in for a part left blank, in the box and in the copied text. */
export const BLANKS: Fields = {
  goal: 'what I need to decide', source1: 'the last version or record', source2: 'the current version or record', source3: '', rule: 'what has to be true for a yes', check: 'the fact that would change my mind if it were wrong',
};

interface Preset { label: string; fields: Fields; /** The first two things to ask for, in this task's own words. */ changed: string; recommend: string; update: string }
const EMPTY: Fields = { goal: '', source1: '', source2: '', source3: '', rule: '', check: '' };

export const PRESETS: Record<Task, Preset> = {
  meeting: {
    label: 'Meeting prep',
    fields: {
      goal: 'What do I need to raise or agree in my next team meeting?',
      source1: 'Notes and actions from the last meeting', source2: 'The current action list', source3: 'The agenda for this meeting',
      rule: 'Raise anything overdue, blocked, or waiting for someone in the room to decide.',
      check: 'The status of each overdue action, with the person who owns it',
    },
    changed: 'What changed since the last meeting', recommend: 'What you recommend I raise, in order of importance', update: 'a new message or action',
  },
  weekly: {
    label: 'Weekly update',
    fields: {
      goal: 'What does my manager need to know this week?',
      source1: 'Last week’s update', source2: 'This week’s task list or tracker', source3: 'Messages about delays or changes',
      rule: 'Lead with anything late, at risk or needing a decision. Leave out routine work.',
      check: 'Every date and number, against the tracker',
    },
    changed: 'What changed since last week’s update', recommend: 'The two or three things you recommend I lead with', update: 'a late change or next week’s tracker',
  },
  report: {
    label: 'Report review',
    fields: {
      goal: 'Is this report ready to share?',
      source1: 'The previous version of the report', source2: 'The current draft', source3: 'The data behind it',
      rule: 'It’s ready only if every headline number matches the data and no open comment is left.',
      check: 'The three numbers people are most likely to quote, against the original data',
    },
    changed: 'What changed between the two versions', recommend: 'Whether you recommend sharing it now, and what to fix first if not', update: 'a new draft or corrected data',
  },
  planning: {
    label: 'Planning',
    fields: {
      goal: 'Is our plan for next month realistic?',
      source1: 'The plan as we last agreed it', source2: 'Who is available, and when', source3: 'New requests since then',
      rule: 'It’s realistic only if every deadline has an owner who is available that week.',
      check: 'Availability, with the people who have the tightest deadlines',
    },
    changed: 'What changed since the plan was agreed', recommend: 'What you recommend we keep, move or drop', update: 'a new request or a change in who is available',
  },
  past: {
    label: 'A past project',
    fields: {
      goal: 'What would I do differently if I ran this project again?',
      source1: 'The original plan or brief', source2: 'The final report or result', source3: 'Notes from along the way',
      rule: 'Count something as a lesson only if the records show it, not because it sounds likely.',
      check: 'The main turning point, with someone who was there',
    },
    changed: 'What changed between the plan and the result, and when', recommend: 'What you recommend I keep and what I do differently next time', update: 'another record from the project',
  },
  other: { label: 'Something else', fields: EMPTY, changed: 'What changed between my sources', recommend: 'What you recommend, judged by my rule', update: 'something new' },
};

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The card as text, ready to paste into any AI chat. */
export function buildWorkflow(fields: Fields, { changed, recommend, update }: Pick<Preset, 'changed' | 'recommend' | 'update'>): string {
  const value = (f: Field) => tidy(fields[f]) || (BLANKS[f] && `[${BLANKS[f]}]`);
  const sources = [value('source1'), value('source2'), value('source3')].filter(Boolean);
  return [
    'Help me with this task. Use only the sources I give you here.',
    '',
    'WHAT I NEED TO DECIDE', value('goal'),
    '',
    'MY SOURCES', ...sources.map((s, i) => `${i + 1}. ${s}`),
    '',
    'MY RULE', value('rule'),
    '',
    'GIVE ME',
    `- ${changed}`,
    `- ${recommend}`,
    '- Evidence beside each important claim: the source, and the exact line or row',
    '- Uncertainties: anything missing, out of date, or that doesn’t match',
    'Keep it short enough to read in a minute.',
    '',
    'WHAT I’LL CHECK MYSELF', value('check'),
    'Tell me where to look for this. I make the final decision.',
    '',
    'WHEN THERE’S AN UPDATE',
    `I’ll add ${update} to this chat and say “Update”. Do the same again with the same goal and rule. Tell me what changed and why, and don’t count anything twice.`,
  ].join('\n');
}
export const workflowText = (task: Task, fields: Fields): string => buildWorkflow(fields, PRESETS[task]);

// ---------------------------------------------------------------------------
// Pip's files, for a real run in the learner's own AI chat.

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const asCsv = (s: Source) => [s.columns!, ...s.lines.map((l) => l.cells)].map((row) => row.map(csvCell).join(',')).join('\n') + '\n';
const asText = (s: Source) => [s.name, '(Made-up example from Untutorial)', '', ...s.lines.map((l) => l.cells[0])].join('\n') + '\n';

export const STARTER_FILES = [
  { id: 'review', name: 'last-review.txt', type: 'text/plain', content: asText(REVIEW) },
  { id: 'tracker', name: 'rsvp-tracker.csv', type: 'text/csv', content: asCsv(TRACKER) },
  { id: 'update', name: 'late-update.txt', type: 'text/plain', content: asText(MESSAGE) },
] as const;
export const fileHref = (f: { type: string; content: string }) => `data:${f.type};charset=utf-8,${encodeURIComponent(f.content)}`;

export const STARTER_PROMPT = buildWorkflow(
  {
    goal: 'Are we ready to send the host briefing for our team event?',
    source1: 'last-review.txt: last week’s review, with the rule', source2: 'rsvp-tracker.csv: who has replied so far', source3: '',
    rule: `Send it once at least ${NEEDED} people have confirmed. A hold is not a confirmation.`,
    check: `Whether ${GROUPS[2].name} has confirmed since the tracker was updated`,
  },
  { changed: 'What changed since last week', recommend: 'Whether you recommend sending it now or waiting', update: 'a new message' },
);
/** For anyone who can't attach files. */
export const STARTER_PASTE = [STARTER_PROMPT, '', ...STARTER_FILES.slice(0, 2).flatMap((f) => [`--- ${f.name} ---`, f.content])].join('\n').trim();
export const STARTER_UPDATE = `Update\n\n${MESSAGE.lines.map((l) => l.cells[0]).join('\n')}`;
