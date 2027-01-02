// Everything here is made up. Numbers live in one place, and every line, claim and answer is built
// from them, so the documents, the briefing and its evidence can't disagree.

export interface Line { id: string; /** How a reference names it: "line 2" or "Group C". */ label: string; cells: string[] }
export interface Source { id: string; name: string; /** What it's for, before anyone opens it. */ note: string; /** Only tables have these. */ columns?: string[]; lines: Line[] }
/** Points at exact lines or rows, never just a document. */
export interface Ref { source: Source; lines: string[] }
export interface Claim { id: string; text: string; refs: Ref[] }

const textSource = (id: string, name: string, note: string, lines: [id: string, text: string][]): Source =>
  ({ id, name, note, lines: lines.map(([line, text], i) => ({ id: line, label: `line ${i + 1}`, cells: [text] })) });

export function refLabel({ source, lines }: Ref): string {
  return `${source.name}: ${source.lines.filter((l) => lines.includes(l.id)).map((l) => l.label).join(', ')}`;
}

// ---------------------------------------------------------------------------
// The event

export const CAPACITY = 50;
export const NEEDED = 45;
export const LAST_WEEK = 34;
export const GROUPS = [
  { id: 'a', name: 'Group A', confirmed: 22, held: 0 },
  { id: 'b', name: 'Group B', confirmed: 16, held: 0 },
  { id: 'c', name: 'Group C', confirmed: 0, held: 8 },
] as const;
const GROUP_C = GROUPS[2];

export interface Tally { confirmed: number; held: number; left: number; ready: boolean }
/** With the message, Group C's holds move to confirmed. Nobody is added. */
export function tally(withMessage: boolean): Tally {
  const held = GROUPS.reduce((n, g) => n + g.held, 0);
  const confirmed = GROUPS.reduce((n, g) => n + g.confirmed, 0);
  const moved = withMessage ? GROUP_C.held : 0;
  return { confirmed: confirmed + moved, held: held - moved, left: CAPACITY - confirmed - moved, ready: confirmed + moved >= NEEDED };
}
export const BEFORE = tally(false);
export const AFTER = tally(true);

export const REVIEW = textSource('review', 'Last week’s review', 'Has the rule for deciding', [
  ['capacity', `Room capacity: ${CAPACITY}.`],
  ['rule', `Send the host briefing once at least ${NEEDED} people have confirmed.`],
  ['hold', 'A hold is not a confirmation.'],
  ['last', `Last week: ${LAST_WEEK} confirmed.`],
]);
export const TRACKER: Source = {
  id: 'tracker', name: 'RSVP tracker', note: 'Who has replied so far', columns: ['Group', 'Confirmed', 'Held'],
  lines: GROUPS.map((g) => ({ id: g.id, label: g.name, cells: [g.name, String(g.confirmed), String(g.held)] })),
};
export const MESSAGE = textSource('message', 'New message', 'Sent 15 minutes before the meeting', [
  ['accepted', `All ${GROUP_C.held} people in Group C have accepted.`],
  ['same', 'These are the same people already recorded as held in the tracker.'],
  ['move', 'Move them to confirmed; don’t add new entries.'],
]);

export const FIRST_BRIEFING: { claims: Claim[]; check: Claim } = {
  claims: [
    { id: 'confirmed', text: `${BEFORE.confirmed} people have confirmed, up ${BEFORE.confirmed - LAST_WEEK} from last week.`, refs: [{ source: TRACKER, lines: ['a', 'b'] }, { source: REVIEW, lines: ['last'] }] },
    { id: 'held', text: `${BEFORE.held} are still on hold, so they don’t count yet.`, refs: [{ source: TRACKER, lines: ['c'] }, { source: REVIEW, lines: ['hold'] }] },
    { id: 'verdict', text: `That’s short of the ${NEEDED} you need. Wait before sending the host briefing.`, refs: [{ source: REVIEW, lines: ['rule'] }] },
  ],
  check: { id: 'check', text: 'Has Group C confirmed since the tracker was updated?', refs: [{ source: TRACKER, lines: ['c'] }] },
};
export const SECOND_BRIEFING: { claims: Claim[]; check: Claim } = {
  claims: [
    { id: 'confirmed', text: `${AFTER.confirmed} people have confirmed, up from ${BEFORE.confirmed}.`, refs: [{ source: MESSAGE, lines: ['accepted', 'move'] }, { source: TRACKER, lines: ['a', 'b', 'c'] }] },
    { id: 'verdict', text: `That passes the ${NEEDED} you need. Ready to send the host briefing.`, refs: [{ source: REVIEW, lines: ['rule'] }] },
    { id: 'left', text: `${AFTER.left} places remain.`, refs: [{ source: REVIEW, lines: ['capacity'] }] },
  ],
  check: { id: 'check', text: `Did all ${GROUP_C.held} really accept, and is each person on the list only once?`, refs: [{ source: MESSAGE, lines: ['accepted', 'same'] }, { source: TRACKER, lines: ['c'] }] },
};

export const ASKS = ['summary', 'yes-no', 'full'] as const;
export type Ask = (typeof ASKS)[number];
export const ASK_TEXT: Record<Ask, string> = {
  summary: 'Summarise these for me.',
  'yes-no': 'Are we ready? Just yes or no.',
  full: 'Tell me what changed, whether we are ready, and what I should verify before acting.',
};
/** What the two thinner requests get: correct, and not enough. */
export const THIN_ANSWERS: Record<Exclude<Ask, 'full'>, { says: string; answer: string; missing: string }> = {
  summary: {
    says: 'You asked for a summary!',
    answer: `The room holds ${CAPACITY}. Last week, ${LAST_WEEK} people had confirmed. ${GROUPS.map((g) => `${g.name} has ${g.confirmed || g.held} ${g.confirmed ? 'confirmed' : 'on hold'}`).join(', ')}.`,
    missing: 'All true. But your manager asked if you’re ready, and this doesn’t say.',
  },
  'yes-no': {
    says: 'You asked for yes or no!',
    answer: 'No.',
    missing: 'That’s right. But your manager will ask why, and you’d have nothing to show.',
  },
};

/** Answers to "You said wait. What changed?" */
export const REASONS = ['moved', 'new-people', 'still-held'] as const;
export type Reason = (typeof REASONS)[number];
export const REASON_TEXT: Record<Reason, { label: string; reply: string; refs: Ref[] }> = {
  moved: {
    label: `The ${GROUP_C.held} people on hold have confirmed`,
    reply: `Exactly. Group C’s ${GROUP_C.held} holds became confirmations. They weren’t counted twice.`,
    refs: [],
  },
  'new-people': {
    label: `${GROUP_C.held} new people signed up`,
    reply: `Have another look at the message. They’re the same ${GROUP_C.held} people who were on hold. Adding them as new would put ${BEFORE.confirmed + 2 * GROUP_C.held} names on the list, for a room of ${CAPACITY}.`,
    refs: [{ source: MESSAGE, lines: ['same', 'move'] }],
  },
  'still-held': {
    label: 'Nothing, Group C is still on hold',
    reply: `That’s what the tracker says, but it’s out of date. The message says all ${GROUP_C.held} have accepted.`,
    refs: [{ source: MESSAGE, lines: ['accepted'] }],
  },
};

// ---------------------------------------------------------------------------
// A different job: no adding up. The answer turns on who, not how many.

export const RULES = textSource('rules', 'Cover rules', 'What each day needs', [
  ['two', 'Each day needs two people.'],
  ['refunds', 'At least one of them must be able to approve refunds.'],
  ['approvers', 'Asha and Dev can approve refunds.'],
]);
export const ROTA: Source = {
  id: 'rota', name: 'Weekend rota', note: 'Made on Monday', columns: ['Day', 'On duty'],
  lines: [
    { id: 'sat', label: 'Saturday', cells: ['Saturday', 'Asha, Bilal'] },
    { id: 'sun', label: 'Sunday', cells: ['Sunday', 'Chen, Dev'] },
  ],
};
export const SWAP = textSource('swap', 'Message from Asha', 'Sent today', [['swap', 'Chen and I are swapping days this weekend.']]);
export const PHONES = textSource('phones', 'Team phone list', 'Everyone’s mobile number', [['phones', 'Names and mobile numbers for the whole team.']]);

export const OTHER_SOURCES = [RULES, ROTA, SWAP, PHONES] as const;
export const OTHER_IDS = ['rules', 'rota', 'swap', 'phones'] as const;
export type OtherId = (typeof OTHER_IDS)[number];

export const OTHER_ASKS = ['summary', 'cover', 'hiring'] as const;
export type OtherAsk = (typeof OTHER_ASKS)[number];
export const OTHER_ASK_TEXT: Record<OtherAsk, string> = {
  summary: 'Summarise the weekend rota.',
  cover: 'Is Saturday covered? Tell me why, and what to check.',
  hiring: 'Should we hire more people?',
};

export const OUTCOMES = ['solved', 'missing-source', 'wrong-question'] as const;
export interface OtherAnswer { outcome: (typeof OUTCOMES)[number]; claims: Claim[]; feedback: string }

/** Pip uses only what it was given, so a gap in the setup shows up in the answer. */
export function otherAnswer(given: readonly OtherId[], ask: OtherAsk): OtherAnswer {
  const has = (id: OtherId) => given.includes(id);
  const saturday = has('swap') ? 'Chen and Bilal' : 'Asha and Bilal';
  const rotaRefs: Ref[] = [{ source: ROTA, lines: ['sat'] }, ...(has('swap') ? [{ source: SWAP, lines: ['swap'] }] : [])];
  const thin = (outcome: OtherAnswer['outcome'], text: string, feedback: string, refs: Ref[] = []): OtherAnswer => ({ outcome, claims: [{ id: 'answer', text, refs }], feedback });

  if (ask === 'hiring') return thin('wrong-question', 'I can’t tell from these. They only cover this weekend.', 'That’s a bigger question than today’s. What do you have to confirm before you go home?');
  if (!has('rota')) return thin('missing-source', 'I don’t know who is working. Nobody gave me that.', 'Pip can only use what you give it. Which document says who is on duty?');
  if (ask === 'summary') return thin('wrong-question', `${saturday} are on duty on Saturday, ${has('swap') ? 'Asha and Dev' : 'Chen and Dev'} on Sunday.`, 'That’s who is working. It doesn’t tell you if you can confirm Saturday. What would?', rotaRefs);
  if (!has('rules')) return thin('missing-source', `${saturday} are on duty on Saturday. I don’t know if that’s enough.`, 'Pip has the names but nothing to judge them against. What’s missing?', rotaRefs);
  if (!has('swap')) {
    return thin('missing-source', 'Yes, Saturday is covered: Asha and Bilal are on duty, and Asha can approve refunds.', 'A confident answer from what Pip was given. Is there anything newer than Monday’s rota?', [...rotaRefs, { source: RULES, lines: ['two', 'refunds', 'approvers'] }]);
  }
  return {
    outcome: 'solved',
    claims: [
      { id: 'answer', text: 'No, Saturday isn’t covered. After the swap, Chen and Bilal are on duty.', refs: rotaRefs },
      { id: 'why', text: 'That’s two people, but neither can approve refunds.', refs: [{ source: RULES, lines: ['refunds', 'approvers'] }] },
    ],
    feedback: has('phones')
      ? 'You gave Pip the rule, the record and the update. It didn’t need the phone list, so leave personal details like that out.'
      : 'You gave Pip the rule, the record and the update, and asked for a decision. That’s the whole method.',
  };
}

export const CHECKS = ['rules', 'rota', 'swap'] as const;
export type Check = (typeof CHECKS)[number];
export const CHECK_TEXT: Record<Check, string> = {
  swap: 'Good choice. The answer changed because of that one message, so ask Chen if the swap is agreed.',
  rules: 'Worth a look, as the rule decides the answer. But what changed it is the swap, so check that’s agreed too.',
  rota: 'The rota still shows Asha on Saturday, so it can’t tell you if the swap is real. Check the message with Chen.',
};
