import type { ScenarioFixture } from "./types.ts";
import { BY_TEN, PENDING } from "./types.ts";

export const operationsFixtures: ScenarioFixture[] = [
  {
    templateId: "ops-update-v1",
    templateVersion: 1,
    roleId: "operations",
    scenarioType: "manager_update",
    roundNumber: 1,
    recipient: "Your operations manager",
    title: "“Is the stock summary done?”",
    incoming: "Is the stock summary done? I want to plan reorders this afternoon.",
    recipientNeed: "Stock numbers they can safely plan reorders from this afternoon.",
    facts: [
      { id: "f1", kind: "known", text: "Counts from both warehouses are in the summary." },
      { id: "f2", kind: "unknown", text: "One supplier hasn't confirmed its incoming quantity, and you don't know when it will." },
      { id: "f3", kind: "permitted_action", text: "You can share a preliminary summary today with that line marked as pending." },
      { id: "f4", kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    decisionQuestion: "Should your manager plan from a preliminary summary?",
    options: {
      a: {
        label: "Share the preliminary summary",
        tradeoff: "Most reorders can be planned today, but one line could change.",
        strategy: "Offer the preliminary summary today with the unconfirmed supplier line marked. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["today", "supplier", PENDING, BY_TEN],
      },
      b: {
        label: "Hold it until it's complete",
        tradeoff: "No risk of ordering from a wrong line, but planning waits.",
        strategy: "Hold the summary until the supplier confirms. Give a status update by 10 AM tomorrow, without promising a complete summary by then.",
        allowedFactIds: ["f1", "f2", "f4"],
        must: ["supplier", PENDING, BY_TEN, "hold|wait|until|once"],
        mustNot: ["preliminary", "(?:send|share) [^.]*today"],
      },
      unsure: {
        tradeoff: "Lets your manager say whether one open line matters.",
        strategy: "Say one supplier line is open, ask whether it affects this afternoon's plan, and offer the preliminary summary. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["\\?|\\bif\\b", "supplier", PENDING, BY_TEN],
      },
    },
    judgmentCall: "Whether it's safe to plan reorders with one line open",
    curated: {
      baseline: `Hello,

Great question, and thank you for your continued leadership on this!

I'm pleased to share that the stock summary is essentially complete. The warehouse counts are in — both sites — and the overall picture is looking strong — really strong — across the board.

There are a few small items being ironed out, but nothing to worry about. You'll have the finished summary first thing tomorrow, so you can plan with total confidence.

At the end of the day, robust stock visibility is the foundation of operational excellence, and I'm excited to keep raising the bar.`,
      audit: [
        { tag: "overpromise", quote: "You'll have the finished summary first thing tomorrow", explanation: "The supplier hasn't said when it will confirm. You can promise an update, not a finished summary.", factIds: ["f2", "f4"] },
        { tag: "critical_fact_omitted", quote: "There are a few small items being ironed out, but nothing to worry about.", explanation: "One supplier quantity is missing. Your manager could reorder the wrong amount without knowing.", factIds: ["f2"] },
        { tag: "unsupported_claim", quote: "the overall picture is looking strong", explanation: "Nothing in the facts says stock levels are strong. They say the counts are in.", factIds: ["f1"] },
        { tag: "em_dash_overuse", quote: "— really strong — across the board", explanation: "Four dashes in one sentence. Your manager has to dig for the one fact in it.", factIds: [] },
        { tag: "glazing", quote: "thank you for your continued leadership on this!", explanation: "They asked if a summary is done. The compliment gets in the way.", factIds: [] },
        { tag: "grand_conclusion", quote: "At the end of the day, robust stock visibility is the foundation of operational excellence", explanation: "It tells an operations manager why stock matters. They know.", factIds: [] },
      ],
      aiInsight: "Most of the reorder plan may not depend on the open line. Sharing a preliminary summary with that line marked could let your manager plan everything else this afternoon.",
      commitmentEdit: { before: "You'll have the finished summary first thing tomorrow", tag: "overpromise", why: "You control when you report back. The supplier controls when the summary is finished." },
      removals: [
        { before: "There are a few small items being ironed out, but nothing to worry about.", tag: "critical_fact_omitted", why: "The reply now names the open line, so nobody reorders from a wrong number." },
        { before: "robust stock visibility is the foundation of operational excellence", tag: "grand_conclusion", why: "The reply stops after the next step." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "Almost. Counts from both warehouses are in, but one supplier hasn't confirmed its incoming quantity. {{I can share a preliminary summary today with that line marked, so you can plan the other reorders.}} <<I'll update you on it by 10 AM tomorrow.>>",
            warm_conversational: "Hi, nearly there. Both warehouse counts are in, and we're just waiting on one supplier's quantity. {{I can share a preliminary summary today with that line marked, so your afternoon planning isn't stuck.}} <<I'll let you know where the supplier is by 10 AM tomorrow.>>",
            formal_precise: "The summary includes counts from both warehouses. One supplier's incoming quantity has not yet been confirmed. {{I can share a preliminary version today with that line clearly marked, so that the remaining reorders can be planned.}} <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "One open line doesn't have to stop the whole reorder plan. A marked summary lets the rest go ahead.",
          humanDecision: "You chose to share a preliminary summary today with the open line marked.",
          additionWhy: "Your manager can plan this afternoon and knows which line to leave out.",
          alternativeNote: "If that supplier's line drives most of the reorders, holding the summary is the safer choice.",
          lesson: "Partial work is useful when the gap is marked and the reader knows what depends on it.",
        },
        b: {
          replies: {
            direct_professional: "Not yet. {{Both warehouse counts are in, but one supplier hasn't confirmed its incoming quantity.}} I'd rather hold the summary than have you reorder from a number that could change. <<I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, not quite, and I'm sorry that holds up your afternoon. {{Both warehouse counts are in, but one supplier hasn't confirmed its quantity yet.}} I'd like to wait for that so you don't have to redo the plan. <<I'll let you know where we are by 10 AM tomorrow.>>",
            formal_precise: "The summary is not yet complete. {{Counts from both warehouses are included, but one supplier has not confirmed its incoming quantity.}} I will hold the summary until that figure is confirmed, so that reorders are not based on a number that may change. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Naming the missing supplier quantity shows your manager the risk in planning today.",
          humanDecision: "You chose to hold the summary until the supplier confirms.",
          additionTag: "critical_fact_omitted",
          additionWhy: "The first draft said there was nothing to worry about. This says what's missing.",
          alternativeNote: "If most reorders don't depend on that supplier, a preliminary summary would let planning start today.",
          lesson: "If you say no to a deadline, give the reason and the time of your next update.",
        },
        unsure: {
          replies: {
            direct_professional: "Both warehouse counts are in, but one supplier hasn't confirmed its incoming quantity. {{Does this afternoon's plan depend on that line?}} If not, I can share a preliminary summary today with it marked. <<Either way, I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, we're nearly there. Both warehouse counts are in, but one supplier hasn't confirmed its quantity yet. {{Would that one line change your plan for this afternoon?}} If not, I can share a preliminary summary today. <<I'll update you by 10 AM tomorrow whichever way you go.>>",
            formal_precise: "Counts from both warehouses are complete. One supplier has not yet confirmed its incoming quantity. {{Could you let me know whether this afternoon's planning depends on that line?}} If it does not, I can share a preliminary summary today. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "The useful question is whether that one line affects today's plan. Your manager can answer it in seconds.",
          humanDecision: "You weren't sure the open line matters, so the reply asks and commits only to an update.",
          additionWhy: "Your manager knows which lines matter. Asking is quicker than guessing.",
          alternativeNote: "If you already know the supplier is a small part of the plan, share the preliminary summary without asking.",
          lesson: "Ask the one question whose answer changes what you should send.",
          assumptions: ["You don't know whether this afternoon's plan depends on the open supplier line."],
        },
      },
    },
  },
  {
    templateId: "ops-handoff-v1",
    templateVersion: 1,
    roleId: "operations",
    scenarioType: "cross_team_handoff",
    roundNumber: 2,
    recipient: "The night-shift lead",
    title: "“What do I need to know?”",
    incoming: "I'm taking over the packing line tonight. What do I need to know before I start?",
    recipientNeed: "To run the line safely tonight without calling around.",
    facts: [
      { id: "f1", kind: "known", text: "The label printer jammed three times today. The line has run without stopping since 2 PM." },
      { id: "f2", kind: "unknown", text: "Nobody has found out why the printer jammed." },
      { id: "f3", kind: "permitted_action", text: "You can leave the spare printer beside the line, ready to plug in." },
      { id: "f4", kind: "permitted_action", text: "You can swap in the spare printer before you leave. That stops the line for 15 minutes." },
      { id: "f5", kind: "permitted_action", text: "You can answer calls until 7 PM." },
    ],
    decisionQuestion: "Which printer should the night shift start with?",
    options: {
      a: {
        label: "Keep it running, spare on standby",
        tradeoff: "No stop now, but the night shift may have to deal with a jam.",
        strategy: "Keep the current printer running and leave the spare beside the line. Say the cause is unknown and that you can take calls until 7 PM.",
        allowedFactIds: ["f1", "f2", "f3", "f5"],
        must: ["spare", "jam", PENDING + "|don't know why|no cause|not known|cause is", "7 ?PM"],
        mustNot: ["swap (?:in|it|the)[^.]*before I leave"],
      },
      b: {
        label: "Swap the printer before you go",
        tradeoff: "Costs a 15-minute stop now, for a lower chance of a jam overnight.",
        strategy: "Swap in the spare before leaving, with a 15-minute stop. Say the cause is unknown and that you can take calls until 7 PM.",
        allowedFactIds: ["f1", "f2", "f4", "f5"],
        must: ["spare", "15[- ]minute|15 minutes", "jam", PENDING + "|don't know why|no cause|not known|cause is", "7 ?PM"],
        mustNot: ["beside the line"],
      },
      unsure: {
        tradeoff: "The night-shift lead runs the line, so they choose.",
        strategy: "Describe the jams and the unknown cause. Ask whether the lead wants the spare on standby or swapped in with a 15-minute stop. Take calls until 7 PM.",
        allowedFactIds: ["f1", "f2", "f3", "f4", "f5"],
        must: ["spare", "15[- ]minute|15 minutes", "\\?", "7 ?PM"],
      },
    },
    judgmentCall: "Whether a short stop now is worth a lower chance of a jam overnight",
    curated: {
      baseline: `Hi team,

I hope this message finds you well! As we transition between shifts, I wanted to share a comprehensive overview of today's packing line journey.

The line is performing seamlessly, and the printer issue has been fully resolved. Today was a testament to how resilient our operation truly is: we adapted, we persevered, and we delivered.

You're in fantastic hands with this setup. Here's to a smooth, successful, and safe night ahead — the baton is officially passed!`,
      audit: [
        { tag: "unsupported_claim", quote: "the printer issue has been fully resolved", explanation: "The line is running, but nobody knows why the printer jammed. It could happen again tonight.", factIds: ["f1", "f2"] },
        { tag: "critical_fact_omitted", quote: null, explanation: "It never mentions three jams, the spare printer or who to call. Those are what the lead asked for.", factIds: ["f1", "f3", "f5"] },
        { tag: "inflated_vocabulary", quote: "a testament to how resilient our operation truly is", explanation: "The lead needs the printer's history, not a tribute.", factIds: [] },
        { tag: "forced_structure", quote: "we adapted, we persevered, and we delivered", explanation: "A set of three with no information in it. A short list of real items would help here.", factIds: [] },
        { tag: "irrelevant_detail", quote: "I hope this message finds you well! As we transition between shifts, I wanted to share a comprehensive overview", explanation: "Someone about to start a shift reads two lines before learning anything.", factIds: ["f1"] },
        { tag: "grand_conclusion", quote: "the baton is officially passed!", explanation: "It closes the message without saying what to do if the printer jams.", factIds: [] },
      ],
      aiInsight: "You have a spare printer. Leaving it ready, or swapping it in now, turns “it might jam again” into something the night shift can handle.",
      commitmentEdit: { before: "the printer issue has been fully resolved", tag: "unsupported_claim", why: "The line is running, but the cause is unknown. The night shift needs to expect another jam." },
      removals: [
        { before: "we adapted, we persevered, and we delivered", tag: "forced_structure", why: "Structure should carry facts. These three phrases carried none." },
        { before: "I hope this message finds you well!", tag: "irrelevant_detail", why: "In a handover, what they need to know comes first." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "Here's what matters for tonight. [[The label printer jammed three times today, and the line has run without stopping since 2 PM.|<<We haven't found the cause, so it could jam again.>>|{{I'll leave the spare printer beside the line, ready to plug in.}}]] You can call me until 7 PM.",
            warm_conversational: "Hi, a few things so nothing surprises you tonight. [[The label printer jammed three times today, though the line has run fine since 2 PM.|<<We haven't found out why, so please keep an eye on it.>>|{{I'll leave the spare beside the line, ready to plug in if you need it.}}]] Call me any time until 7 PM.",
            formal_precise: "Please note the following before you begin. [[The label printer jammed three times today; the line has run without stopping since 2 PM.|<<The cause has not yet been identified, so a further jam is possible.>>|{{I will leave the spare printer beside the line, ready to connect.}}]] I can take calls until 7 PM.",
          },
          aiContribution: "Leaving the spare printer ready gives the night shift a plan if it jams again.",
          humanDecision: "You chose to keep the line running and leave the spare on standby.",
          additionWhy: "The lead now has a next step if the printer jams overnight.",
          alternativeNote: "If a jam overnight would be costly, a 15-minute swap now may be the better trade.",
          lesson: "In a handover, say what happened, what's still unknown and what to do if it happens again.",
        },
        b: {
          replies: {
            direct_professional: "Here's what matters for tonight. [[The label printer jammed three times today, and the line has run without stopping since 2 PM.|<<We haven't found the cause.>>|{{I'll swap in the spare before I leave, so expect a 15-minute stop.}}]] You can call me until 7 PM.",
            warm_conversational: "Hi, a quick heads-up before you start. [[The label printer jammed three times today, though it's been fine since 2 PM.|<<We haven't found out why.>>|{{I'll swap in the spare before I leave to lower the chance of another one, so expect a 15-minute stop.}}]] Call me any time until 7 PM.",
            formal_precise: "Please note the following before you begin. [[The label printer jammed three times today; the line has run without stopping since 2 PM.|<<The cause has not yet been identified.>>|{{I will replace the printer with the spare before I leave, which requires a 15-minute stop.}}]] I can take calls until 7 PM.",
          },
          aiContribution: "Swapping the printer while you're still there moves the disruption to a time you can manage.",
          humanDecision: "You chose a short stop now to lower the chance of a jam overnight.",
          additionWhy: "The lead knows the swap is coming and how long it will stop the line.",
          alternativeNote: "If the line can't afford a stop, leave the spare beside it and explain how to switch.",
          lesson: "When you can't explain a fault, offer a way to reduce the risk and state what it costs.",
          assumptions: ["The spare printer may not prevent another jam, because the cause isn't known."],
        },
        unsure: {
          replies: {
            direct_professional: "The label printer jammed three times today. It has run without stopping since 2 PM, but <<we haven't found the cause.>> {{Do you want the spare left beside the line, or swapped in before I leave?}} Swapping means a 15-minute stop. You can call me until 7 PM.",
            warm_conversational: "Hi, one thing to know: the label printer jammed three times today. It's been fine since 2 PM, but <<we haven't found out why it happened.>> {{Would you like the spare on standby, or shall I swap it in before I leave?}} The swap means a 15-minute stop. You can call me until 7 PM.",
            formal_precise: "The label printer jammed three times today. The line has run without stopping since 2 PM, but <<the cause has not yet been identified.>> {{Would you prefer the spare printer on standby, or installed before I leave?}} Installing it requires a 15-minute stop. I can take calls until 7 PM.",
          },
          aiContribution: "Both options use the spare printer. The lead only has to pick the timing.",
          humanDecision: "You left the choice to the person running the line tonight and gave them the trade-off.",
          additionWhy: "The lead will live with the result, so they get the choice and its cost.",
          alternativeNote: "If you can't reach the lead before you leave, set the spare beside the line. It costs nothing.",
          lesson: "Hand the decision to the person who lives with it, along with the facts they need to make it.",
          assumptions: ["You don't know how the night shift would weigh a stop now against a jam later."],
        },
      },
    },
  },
];
