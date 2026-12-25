import type { ScenarioFixture } from "./types.ts";
import { BY_TEN, PENDING } from "./types.ts";

export const financeFixtures: ScenarioFixture[] = [
  {
    templateId: "finance-update-v1",
    templateVersion: 1,
    roleId: "finance",
    scenarioType: "manager_update",
    roundNumber: 1,
    recipient: "Your finance manager",
    title: "“Can we mark the reconciliation closed?”",
    incoming: "Can we mark the reconciliation as closed today? I'm writing the month-end status.",
    recipientNeed: "An accurate line for the month-end status.",
    facts: [
      { id: "f1", kind: "known", text: "The reconciliation draft is ready." },
      { id: "f2", kind: "unknown", text: "Two entries are unmatched, and you don't know why yet." },
      { id: "f3", kind: "permitted_action", text: "You can send the draft today with both entries marked." },
      { id: "f4", kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    decisionQuestion: "What should your manager see before month-end is reported?",
    options: {
      a: {
        label: "Send the marked draft today",
        tradeoff: "A second pair of eyes on both entries, but it's visibly unfinished.",
        strategy: "Offer the draft today with both unmatched entries marked, and say it can't be reported as closed. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["today", "unmatched|don't match|do not match", "open|not (?:yet )?(?:be )?closed|can't (?:mark|close)|cannot be", BY_TEN],
      },
      b: {
        label: "Wait until it's closed",
        tradeoff: "One finished version, but your manager can't help with the two entries.",
        strategy: "Keep the reconciliation open and hold the draft until both entries are explained. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f4"],
        must: ["unmatched|don't match|do not match", "open|not (?:yet )?(?:be )?closed|can't (?:mark|close)|cannot be", BY_TEN],
        mustNot: ["(?:send|share) [^.]*today"],
      },
      unsure: {
        tradeoff: "Checks whether seeing the two entries would help.",
        strategy: "Say the reconciliation is still open because of two unmatched entries. Offer the marked draft if useful. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["unmatched|don't match|do not match", "\\?|\\bif\\b", BY_TEN],
      },
    },
    judgmentCall: "Whether your manager should see two unexplained entries now",
    curated: {
      baseline: `Hello,

Thank you for this incredibly important question. Month-end isn't merely a deadline; it's a reflection of our financial integrity.

I'm happy to report that the reconciliation is effectively closed, with just some minor housekeeping remaining. I want to underscore the rigour, diligence, and precision that went into this pivotal exercise.

Everything will be fully matched by tomorrow morning.

In conclusion, this achievement stands as a testament to our unwavering commitment to accuracy, accountability, and excellence.`,
      audit: [
        { tag: "unsupported_claim", quote: "the reconciliation is effectively closed", explanation: "Two entries are unmatched, so it's open. This could put a wrong line in the month-end status.", factIds: ["f2"] },
        { tag: "overpromise", quote: "Everything will be fully matched by tomorrow morning.", explanation: "You don't know why the entries don't match, so you can't say when they will.", factIds: ["f2", "f4"] },
        { tag: "critical_fact_omitted", quote: "just some minor housekeeping remaining", explanation: "It hides the two unmatched entries, which your manager needs to know about before reporting.", factIds: ["f2"] },
        { tag: "antithesis", quote: "Month-end isn't merely a deadline; it's a reflection of our financial integrity.", explanation: "Your manager asked a yes-or-no question. This makes them read a slogan first.", factIds: [] },
        { tag: "inflated_vocabulary", quote: "I want to underscore the rigour, diligence, and precision that went into this pivotal exercise.", explanation: "Praising your own rigour is awkward when two entries are open.", factIds: [] },
        { tag: "grand_conclusion", quote: "this achievement stands as a testament to our unwavering commitment to accuracy, accountability, and excellence", explanation: "It celebrates something that isn't finished.", factIds: [] },
      ],
      aiInsight: "Your manager may recognise the two entries. Sending the draft today with both marked could clear them up sooner than working on them alone.",
      commitmentEdit: { before: "Everything will be fully matched by tomorrow morning.", tag: "overpromise", why: "You can't date a fix for something you haven't explained. You can date your next update." },
      removals: [
        { before: "just some minor housekeeping remaining", tag: "critical_fact_omitted", why: "The reply now says two entries are unmatched, so the month-end status can be accurate." },
        { before: "this achievement stands as a testament to our unwavering commitment", tag: "grand_conclusion", why: "An open reconciliation needs a next step, not a celebration." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "Not yet, so please report it as open. The draft is ready, but two entries are unmatched and I don't know why. {{I can send it to you today with both marked, in case you recognise them.}} <<I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, not quite, so it's best to show it as open for now. The draft is ready, but two entries are unmatched and I haven't worked out why. {{I can send it to you today with both marked, in case either looks familiar.}} <<I'll let you know how it's going by 10 AM tomorrow.>>",
            formal_precise: "The reconciliation should be reported as open. The draft is ready, but two entries are unmatched and the reason is not yet known. {{I can send the draft today with both entries marked for your review.}} <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Showing your manager the two entries might solve them, because they may recognise what you don't.",
          humanDecision: "You chose to share the marked draft today and leave the reconciliation open.",
          additionWhy: "It gives your manager a way to help, and the month-end status stays accurate.",
          alternativeNote: "If your manager only needs a status line, keep the draft and say it's still open.",
          lesson: "Show the open item. Someone else may already know the answer.",
        },
        b: {
          replies: {
            direct_professional: "Not today. {{Two entries are still unmatched, and I don't know why yet, so please report it as open.}} The draft is ready otherwise, and I'd rather hold it until I can explain both. <<I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, I'm afraid not today. {{Two entries are still unmatched and I haven't worked out why, so it's best to show it as open.}} The rest of the draft is ready, and I'd like to explain those two before you see it. <<I'll let you know where I am by 10 AM tomorrow.>>",
            formal_precise: "The reconciliation cannot be closed today. {{Two entries are unmatched and the reason is not yet known, so it should be reported as open.}} The draft is otherwise ready, and I will hold it until both entries are explained. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Giving your manager the exact wording for the status, “open”, answers what they're really asking.",
          humanDecision: "You chose to explain both entries before sharing the draft.",
          additionTag: "critical_fact_omitted",
          additionWhy: "Your manager is writing a report. They need the true status and the reason.",
          alternativeNote: "If the two entries stay unexplained tomorrow, share the marked draft and ask for help.",
          lesson: "“Almost done” and “done” are different facts. In a report, only one of them is true.",
        },
        unsure: {
          replies: {
            direct_professional: "Not yet, so please report it as open. The draft is ready, but two entries are unmatched and I don't know why. {{Would it help to see it today with both marked?}} <<Either way, I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, not quite yet, so it's best to show it as open. The draft is ready, but two entries are unmatched and I'm still working out why. {{Would you like to see it today with both marked, or wait until I've explained them?}} <<I'll update you by 10 AM tomorrow.>>",
            formal_precise: "The reconciliation should be reported as open. The draft is ready, but two entries are unmatched and the reason is not yet known. {{If it would assist you, I can send the draft today with both entries marked.}} <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Your manager gets the status line now, whatever they decide about seeing the draft.",
          humanDecision: "You weren't sure they'd want an unfinished draft, so the reply answers the question and offers it.",
          additionWhy: "It offers help without making your manager read something they don't need.",
          alternativeNote: "If your manager knows these accounts well, send the marked draft without asking.",
          lesson: "Answer the question first. Then offer the extra.",
          assumptions: ["You don't know whether your manager wants to look at unfinished work today."],
        },
      },
    },
  },
  {
    templateId: "finance-help-v1",
    templateVersion: 1,
    roleId: "finance",
    scenarioType: "request_for_help",
    roundNumber: 2,
    recipient: "A project lead",
    title: "“Can you get this invoice paid?”",
    incoming: "Can you help me get this supplier invoice paid this week? They keep chasing me.",
    recipientNeed: "To know what's blocking the payment and what they can do about it.",
    facts: [
      { id: "f1", kind: "known", text: "The invoice has no order number, so it can't go into a payment run." },
      { id: "f2", kind: "unknown", text: "You don't know whether an order was ever raised." },
      { id: "f3", kind: "permitted_action", text: "You can check the order records and reply by 4 PM today." },
      { id: "f4", kind: "permitted_action", text: "You can send the project lead the order request form now." },
    ],
    decisionQuestion: "Who should take the next step?",
    options: {
      a: {
        label: "You check the records first",
        tradeoff: "Saves them a form they may not need, but costs you time today.",
        strategy: "Explain that the invoice has no order number. Offer to check the order records and reply by 4 PM today. Don't promise payment this week.",
        allowedFactIds: ["f1", "f2", "f3"],
        must: ["order number", "4 ?PM", "check"],
        mustNot: ["\\bform\\b"],
      },
      b: {
        label: "They fill in the form now",
        tradeoff: "Starts the process today, but it may duplicate an existing order.",
        strategy: "Explain that the invoice has no order number. Offer the order request form now, and say an order may already exist. Don't promise payment this week.",
        allowedFactIds: ["f1", "f2", "f4"],
        must: ["order number", "form"],
        mustNot: ["4 ?PM"],
      },
      unsure: {
        tradeoff: "The project lead may already know if there's an order.",
        strategy: "Explain that the invoice has no order number. Ask whether an order was raised. Offer to check the records by 4 PM today, or send the form.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["order number", "\\?"],
      },
    },
    judgmentCall: "Who should do the next piece of work",
    curated: {
      baseline: `Hi!

Great to hear from you, and thank you for being so wonderfully proactive with your suppliers!

I'm sorry to hear they've been chasing you. I'm really sorry about that, and I apologise for any stress this has caused.

Leave it with me — I'll get this paid by Friday, no problem at all. Finance is not just a back office, but a true partner in your success.

As always, my door is open, my inbox is ready, and my team is here for you!`,
      audit: [
        { tag: "overpromise", quote: "I'll get this paid by Friday, no problem at all", explanation: "There is a problem. Without an order number the invoice can't go into a payment run.", factIds: ["f1"] },
        { tag: "critical_fact_omitted", quote: null, explanation: "It never says the order number is missing, so the project lead can't help or explain the delay.", factIds: ["f1", "f2"] },
        { tag: "apology_spiral", quote: "I'm really sorry about that, and I apologise for any stress this has caused.", explanation: "Three apologies for something you didn't cause, before any help.", factIds: [] },
        { tag: "glazing", quote: "thank you for being so wonderfully proactive with your suppliers!", explanation: "The supplier is chasing them. The praise doesn't fit and may sound sarcastic.", factIds: [] },
        { tag: "antithesis", quote: "Finance is not just a back office, but a true partner in your success.", explanation: "It promotes Finance when the reader wants to know about one invoice.", factIds: [] },
        { tag: "forced_structure", quote: "my door is open, my inbox is ready, and my team is here for you!", explanation: "Three ways to say “contact me”, and none of them move the invoice.", factIds: [] },
      ],
      aiInsight: "The project lead needs something to tell the supplier. Explaining that an order number is missing gives them a true answer, even before anything is paid.",
      commitmentEdit: { before: "I'll get this paid by Friday, no problem at all", tag: "overpromise", why: "The project lead would have passed that date to the supplier. The reply now says what's really blocking it." },
      removals: [
        { before: "I'm really sorry about that, and I apologise for any stress this has caused.", tag: "apology_spiral", why: "The reply spends that space on the missing order number." },
        { before: "Finance is not just a back office, but a true partner in your success.", tag: "antithesis", why: "Being helpful shows it better than saying it." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "I can help, but <<I can't promise payment this week.>> The invoice has no order number, so it can't go into a payment run yet. {{I'll check whether an order was raised and reply by 4 PM today.}} You can tell the supplier the invoice is missing an order number and we're checking our records today.",
            warm_conversational: "Happy to help, and I know it's no fun being chased. The invoice has no order number, so <<I can't promise it'll be paid this week.>> {{Let me check whether an order was raised, and I'll get back to you by 4 PM today.}} For now, you can tell the supplier it's missing an order number and we're checking our records today.",
            formal_precise: "I can assist with this. The invoice does not include an order number and cannot enter a payment run without one, so <<I am unable to confirm payment this week.>> {{I will check whether an order was raised and reply by 4 PM today.}} You may tell the supplier that the order number is missing and that we are checking our records today.",
          },
          aiContribution: "The project lead gets something true to tell the supplier right now.",
          humanDecision: "You chose to check the records yourself before asking them for paperwork.",
          additionWhy: "It names who does what next, and by when.",
          alternativeNote: "If you're short of time today, sending the form lets the project lead start without you.",
          lesson: "Name the real blocker. It helps more than a date you can't guarantee.",
        },
        b: {
          replies: {
            direct_professional: "I can help you move it along, but <<I can't promise payment this week.>> The invoice has no order number, so it can't go into a payment run. {{I can send you the order request form now so you can start that today.}} If you know an order was already raised, tell me and skip the form.",
            warm_conversational: "I know it's no fun being chased, so let's get it moving. The invoice has no order number, which means <<I can't promise it'll be paid this week.>> {{I can send you the order request form now, and filling it in today will get things started.}} If you think there's already an order, let me know first.",
            formal_precise: "I can assist with the next step. The invoice does not include an order number and cannot enter a payment run without one, so <<I am unable to confirm payment this week.>> {{I can send you the order request form now so that the process can begin.}} If an order already exists, please let me know before completing it.",
          },
          aiContribution: "The project lead can act right away instead of waiting on Finance.",
          humanDecision: "You chose to have the project lead start the order request now.",
          additionWhy: "It gives the person asking a step they can take today.",
          alternativeNote: "If there's a fair chance an order exists, checking first avoids raising it twice.",
          lesson: "If someone else can move things forward, show them how and warn them about the catch.",
          assumptions: ["An order may already exist. You haven't checked."],
        },
        unsure: {
          replies: {
            direct_professional: "I can help, but <<I can't promise payment this week.>> The invoice has no order number, so it can't go into a payment run. {{Do you know if an order was raised?}} If you're not sure, I can check and reply by 4 PM today. If there isn't one, I can send you the request form.",
            warm_conversational: "Happy to help. The invoice is stuck because it has no order number, so <<I can't promise it'll be paid this week.>> {{Do you remember if an order was raised for this?}} If you're not sure, I can check and get back to you by 4 PM today. If there wasn't one, I'll send you the form to start it.",
            formal_precise: "I can assist with this. The invoice does not include an order number, so it cannot enter a payment run, and <<I am unable to confirm payment this week.>> {{Could you tell me whether an order was raised?}} If you are unsure, I can check and reply by 4 PM today. If none exists, I can send the request form.",
          },
          aiContribution: "The project lead might know the answer already, which could save you both the work.",
          humanDecision: "You weren't sure an order existed, so the reply asks before anyone does extra work.",
          additionWhy: "One quick answer decides whether you need a search or a form.",
          alternativeNote: "If they're hard to reach today, check the records yourself so the day isn't lost.",
          lesson: "Before doing the work, ask who already has the answer.",
          assumptions: ["You don't know whether an order was ever raised."],
        },
      },
    },
  },
];
