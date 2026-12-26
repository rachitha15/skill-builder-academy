// The main challenge: tomorrow's leadership presentation. Deterministic, no model calls.
import type { GoalId, Situation } from "./contract.ts";

export const CHALLENGE: Situation = {
  id: "leadership-presentation",
  roleId: "general",
  from: "Maya, your manager",
  incoming: "Are we on track for tomorrow's leadership presentation? Anything I should flag?",
  facts: [
    { kind: "known", text: "Three of the four report sections are ready." },
    { kind: "known", text: "The fourth has your team's financial figures. They don't match Finance's." },
    { kind: "unknown", text: "You and Finance are working on it. They haven't said when it will be sorted out." },
    { kind: "known", text: "Maya decides: present part of the report, or postpone." },
    { kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
  ],
  draft: {
    greeting: "Hi Maya,",
    lines: [
      {
        id: "l1", kind: "slop", patterns: ["antithesis", "em_dash_overuse"],
        text: "We're not just preparing a report — we're ensuring leadership has a clear and actionable view of progress.",
        note: "Nobody accused it of being just a report.",
      },
      {
        id: "l2", kind: "fine", patterns: [], label: "Progress",
        text: "Three of the four sections are complete.",
        note: "True, and useful. Keep this one.",
      },
      {
        id: "l3", kind: "fine", patterns: [], label: "Alignment",
        text: "We are working with Finance to reconcile the remaining numbers.",
        note: "True, but vague. The figures don't match, so say that.",
        ifPicked: { heading: "Good instinct. That one’s vague.", body: "It hides that the figures don’t match. But the bigger trouble is the promise marked below." },
      },
      {
        id: "l4", kind: "risk", patterns: [], label: "Next steps",
        text: "Finance will confirm the figures by 10 AM tomorrow, and we'll be ready for the presentation.",
      },
      {
        id: "l5", kind: "slop", patterns: ["grand_conclusion", "forced_structure"],
        text: "Ultimately, our focus is on ensuring clarity, accuracy, and alignment.",
        note: "Three noble nouns. Still no answer.",
      },
    ],
    signoff: "Thanks",
    risk: {
      noun: "promise",
      explanation: "You can promise a status update at 10. You can't promise when Finance will confirm the figures.",
    },
  },
};

export const BRIEF_FIELDS = ["recipient", "goal", "context", "constraints", "voice"] as const;
export type BriefField = (typeof BRIEF_FIELDS)[number];
export const FIELD_NAMES: Record<BriefField, { label: string; asks: string }> = {
  recipient: { label: "To", asks: "Who is it, and what do they need it for?" },
  goal: { label: "Goal", asks: "What should they know, decide or do?" },
  context: { label: "Context", asks: "What's true, and what's still open?" },
  constraints: { label: "Constraints", asks: "What must it not promise or assume?" },
  voice: { label: "Voice", asks: "How should it sound?" },
};
export type Brief = Record<BriefField, string>;

const RECIPIENT = "Maya, my manager. She has to brief leadership.";
const CONTEXT = "Three of four sections are ready. In the fourth, our figures don't match Finance's, and there's no date for a fix.";
const NO_PROMISES = "Don't promise a date for Finance. Don't present the financial figures as final. I can update her by 10 AM tomorrow.";
const VOICE = "Short and candid. We work together every day.";

/** The brief before the learner has said what they need. */
export const STARTING_BRIEF: Partial<Brief> = { recipient: RECIPIENT, context: CONTEXT, constraints: NO_PROMISES, voice: VOICE };

export interface GoalOutcome {
  label: string;
  feedback: string;
  brief: Brief;
  /** Fields that differ from STARTING_BRIEF. */
  changed: BriefField[];
  headline: string;
  reply: string;
  /** The part of the reply that replaces the risky line. */
  fix: string;
  response: string;
  /** What the simulated response shows. */
  effect: string;
  credit: { you: string; ai: string; them: string };
}

export const GOAL_QUESTION = "What do you actually need from your manager?";
export const ORIGINAL_RESPONSE = "Great, I'll tell leadership the final report will be ready by 10.";
export const ORIGINAL_EFFECT = "Now Maya has made your promise to leadership.";

export const GOALS: Record<GoalId, GoalOutcome> = {
  acknowledge: {
    label: "Acknowledge the progress",
    feedback: "Fair, three finished sections is real progress. But Maya asked what to flag, and this goal leaves her to work out what to do about it.",
    brief: { recipient: RECIPIENT, goal: "She should know what's ready and what isn't.", context: CONTEXT, constraints: NO_PROMISES, voice: VOICE },
    changed: ["goal"],
    headline: "Honest now. But she still has to ask.",
    reply:
      "Three of the four sections are ready for tomorrow. One thing to flag: our financial figures don't match Finance's, and they haven't said when that will be sorted out. I'll update you by 10 AM tomorrow.",
    fix: "I'll update you by 10 AM tomorrow.",
    response: "Thanks for the heads-up. So do we go ahead tomorrow or not?",
    effect: "No false promise. But the real question arrives one email later.",
    credit: {
      you: "The facts, the limits on what to promise, and the goal: keep her informed.",
      ai: "Pulled the mismatch out of the bullet points and labeled it as the thing to flag.",
      them: "Whether to go ahead tomorrow. The email never asked, so she had to.",
    },
  },
  decide: {
    label: "Decide: present the finished sections, or postpone",
    feedback: "That's the useful one. Maya has a decision to make before tomorrow, so the email should ask for it.",
    brief: {
      recipient: RECIPIENT,
      goal: "She should choose: present the three finished sections, or postpone.",
      context: CONTEXT,
      constraints: `${NO_PROMISES} Don't make the choice for her.`,
      voice: VOICE,
    },
    changed: ["goal", "constraints"],
    headline: "Now she can decide.",
    reply:
      "Three sections are ready. Our figures and Finance's don't reconcile, so I wouldn't present a financial conclusion yet. I can update you by 10 AM tomorrow. Would you prefer to present the three completed sections or postpone until the numbers are confirmed?",
    fix: "I can update you by 10 AM tomorrow.",
    response: "Let's present the three completed sections and leave Finance out until the figures are confirmed.",
    effect: "One email, one decision, and no promise you can't keep.",
    credit: {
      you: "The facts, the two options, the limits on what to promise, and the goal: get a decision.",
      ai: "Put the risk in plain words, and turned your two options into one question she can answer in a line.",
      them: "Whether to present three sections or postpone.",
    },
  },
  ask: {
    label: "Tell me more before we decide",
    feedback: "Sensible, if you ask one question that settles it. “Any thoughts?” would only slow you both down.",
    brief: {
      recipient: RECIPIENT,
      goal: "She should tell me whether leadership needs the financial figures tomorrow.",
      context: CONTEXT,
      constraints: `${NO_PROMISES} Ask one question, not five.`,
      voice: VOICE,
    },
    changed: ["goal", "constraints"],
    headline: "One question that settles it.",
    reply:
      "Three sections are ready, but our financial figures don't match Finance's, and there's no date for a fix. Does leadership need those figures tomorrow? If not, we could present the three finished sections. I'll update you by 10 AM tomorrow either way.",
    fix: "I'll update you by 10 AM tomorrow either way.",
    response: "No, they mainly want progress. Go with the three sections and leave the figures out.",
    effect: "It took a question to get there, but it was the right question.",
    credit: {
      you: "The facts, the limits on what to promise, and the goal: find out what leadership needs.",
      ai: "Put your question where she can't miss it, and said what could happen if the answer is no.",
      them: "What leadership needs to see, and what happens tomorrow.",
    },
  },
  unsure: {
    label: "I'm not sure",
    feedback: "Good time to use AI. Don't ask it to write yet. Ask it what decision Maya has to make. It can lay out the options without picking one for her.",
    brief: {
      recipient: RECIPIENT,
      goal: "I'm not sure yet. Work out what she may need to decide, and show her the options.",
      context: CONTEXT,
      constraints: `${NO_PROMISES} Don't pick an option for her.`,
      voice: VOICE,
    },
    changed: ["goal", "constraints"],
    headline: "You showed her the choice. She makes it.",
    reply:
      "Three sections are ready. The fourth isn't: our financial figures don't match Finance's, and they haven't said when that will be sorted out. I see two options for tomorrow: present the three finished sections, or postpone. Which would you prefer? I'll update you by 10 AM either way.",
    fix: "I'll update you by 10 AM either way.",
    response: "Present the three. Glad I heard this before the meeting.",
    effect: "You didn't need to know the answer. You needed to ask.",
    credit: {
      you: "The facts, the limits on what to promise, and being honest that the goal wasn't clear.",
      ai: "Turned your facts into a clear choice, without picking a side.",
      them: "Which option to take.",
    },
  },
};

/** The one-tap card. The five fields change with each email. The rest can be saved once. */
export const PROMPT_CARD = `Help me write an email.

TO: [recipient and relationship]
GOAL: [what they should know, decide or do]
CONTEXT: [relevant facts, notes or email thread]
CONSTRAINTS: [what I can/cannot promise, disclose or assume]
VOICE: [desired tone or an example of my writing]

Before drafting, identify important gaps and suggest a better approach if one exists. Ask only questions that materially affect the email. Never invent facts or commitments.

Draft the email and review it for natural language. Remove unnecessary praise, forced contrasts, inflated vocabulary, gratuitous em dashes, excessive formatting, grand conclusions, repeated apologies and unnecessary AI disclaimers.

Keep the substance, match my voice and make the intended outcome clear.`;

/** For a real thread, once an email account is connected to the learner's own AI tool. */
export const WORKFLOW_PROMPT =
  "Find the email thread about [subject/sender/date]. Draft a reply that [desired outcome], following my email-writing instructions. Don't send it.\n\nIf more than one thread matches, ask me which one. If the goal, a fact or a commitment is unclear, ask me before drafting.";
