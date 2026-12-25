import type { ScenarioFixture } from "./types.ts";
import { BY_FIVE, BY_TEN, PENDING } from "./types.ts";

export const customerSupportFixtures: ScenarioFixture[] = [
  {
    templateId: "support-update-v1",
    templateVersion: 1,
    roleId: "customer_support",
    scenarioType: "manager_update",
    roundNumber: 1,
    recipient: "Your support manager",
    title: "“Where are we on the export issue?”",
    incoming: "Where are we on the export issue? The customer wants an answer from me today.",
    recipientNeed: "Something true and useful to tell the customer today.",
    facts: [
      { id: "f1", kind: "known", text: "A workaround is written up, and it worked when you tested it." },
      { id: "f2", kind: "unknown", text: "The root cause isn't verified, and there's no date for a fix." },
      { id: "f3", kind: "permitted_action", text: "You can send your manager the workaround today to pass on as a temporary step." },
      { id: "f4", kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    decisionQuestion: "Should the customer get the workaround before there's a fix?",
    options: {
      a: {
        label: "Share the workaround now",
        tradeoff: "The customer can export today, but may think the issue is fixed.",
        strategy: "Offer the tested workaround today, described as temporary. Say the root cause isn't verified. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["workaround", "today", "cause", BY_TEN, "temporary|interim|for now|in the meantime"],
      },
      b: {
        label: "Wait for a confirmed fix",
        tradeoff: "The customer gets one clear answer, but can't export until then.",
        strategy: "Say a tested workaround exists but should be held back until the cause is verified. Say there's no fix date. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f4"],
        must: ["workaround", "cause", BY_TEN, "hold|wait|until|before"],
        mustNot: ["(?:send|share) (?:you )?the workaround"],
      },
      unsure: {
        tradeoff: "Your manager knows how this customer will react to a temporary step.",
        strategy: "Say a tested workaround exists and the cause isn't verified. Ask whether the customer would want a temporary step. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["workaround", "cause", "\\?|\\bif\\b", BY_TEN],
      },
    },
    judgmentCall: "Whether this customer would welcome a temporary step",
    curated: {
      baseline: `Hi,

I'm so sorry for the delay on this. I sincerely apologise for any inconvenience it has caused you, and I'm truly sorry that the customer has had to wait.

I completely understand how important this is. Please rest assured that the team is working tirelessly, and the issue will be fully fixed by tomorrow.

Once again, my deepest apologies. Our customers aren't just users — they're partners, and we will always go above and beyond for them.`,
      audit: [
        { tag: "overpromise", quote: "the issue will be fully fixed by tomorrow", explanation: "The cause isn't verified and nobody has given a date. Your manager would repeat this promise to the customer.", factIds: ["f2"] },
        { tag: "critical_fact_omitted", quote: null, explanation: "It never mentions the tested workaround, the one thing the customer could use today.", factIds: ["f1", "f3"] },
        { tag: "apology_spiral", quote: "I sincerely apologise for any inconvenience it has caused you, and I'm truly sorry that the customer has had to wait.", explanation: "Four apologies and no status. One is plenty, and your manager needs an answer.", factIds: [] },
        { tag: "unsupported_claim", quote: "the team is working tirelessly", explanation: "It sounds reassuring but tells your manager nothing they can pass on.", factIds: ["f2"] },
        { tag: "antithesis", quote: "Our customers aren't just users — they're partners", explanation: "Your manager asked for a status. A slogan can't be forwarded to an upset customer.", factIds: [] },
      ],
      aiInsight: "The customer asked for an answer today, and that doesn't have to mean a fix. A tested workaround could get them exporting again, if it's described as temporary.",
      commitmentEdit: { before: "the issue will be fully fixed by tomorrow", tag: "overpromise", why: "With no verified cause there's no honest fix date. An update by 10 is a promise you can keep." },
      removals: [
        { before: "I sincerely apologise for any inconvenience it has caused you", tag: "apology_spiral", why: "Your manager needs something to tell the customer. Repeated apologies pushed it out." },
        { before: "Our customers aren't just users — they're partners", tag: "antithesis", why: "Showing care here means giving the customer something that works." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "We have a tested workaround but not a fix. {{I can send it to you today to pass on as a temporary step, so the customer can export.}} The root cause isn't verified yet, so please don't give them a fix date. <<I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, there's something useful you can give them today. {{I've tested a workaround that gets the export going, and I can send it to you to pass on as a temporary step.}} We haven't verified the cause yet, so I'd avoid giving a fix date. <<I'll update you by 10 AM tomorrow.>>",
            formal_precise: "A workaround has been documented and tested. {{I can send it to you today to share with the customer as an interim measure.}} The root cause has not yet been verified, and no date for a fix is available. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "The customer's need today is to export, and the workaround does that without waiting for a fix.",
          humanDecision: "You chose to share the workaround now and describe it as temporary.",
          additionWhy: "Your manager gets something true to pass on, and the customer can work today.",
          alternativeNote: "If this customer has been let down by temporary steps before, waiting for a confirmed fix may be kinder.",
          lesson: "Look for what helps today, and label it temporary. A workaround is not a fix.",
        },
        b: {
          replies: {
            direct_professional: "We don't have a fix yet. {{The root cause isn't verified, so I can't give you a date.}} I have a workaround that worked in my test, but I'd hold it back until we know the cause. You can tell the customer we're still investigating. <<I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, I know they want an answer today, so here's the honest one. {{We haven't verified the cause yet, so there's no fix date I can stand behind.}} I do have a workaround that worked in my test, but I'd rather wait and give them one clear answer than send steps that might change. <<I'll update you by 10 AM tomorrow.>>",
            formal_precise: "The issue remains under investigation. {{The root cause has not yet been verified, and no date for a fix is available.}} A tested workaround exists, but I recommend that we wait for a confirmed fix before sending the customer instructions. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "“Still investigating, no date yet” is an answer your manager can give today without having to take it back.",
          humanDecision: "You chose to wait for a confirmed fix before giving the customer steps.",
          additionTag: "critical_fact_omitted",
          additionWhy: "Your manager can explain why there's no date instead of guessing at one.",
          alternativeNote: "If the customer is blocked today, sharing the workaround as a temporary step may help more.",
          lesson: "“We don't know yet, and here's when I'll report back” is a complete answer.",
        },
        unsure: {
          replies: {
            direct_professional: "There's no fix yet, and the root cause isn't verified. We do have a tested workaround. {{Would this customer want a temporary step today?}} If so, I can send it to you to pass on. <<Either way, I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, no fix yet, and we haven't verified the cause. I do have a workaround that worked in my test. {{You know this customer better than I do: would a temporary step help them today?}} If so, I can send it to you. <<I'll update you by 10 AM tomorrow either way.>>",
            formal_precise: "The root cause has not yet been verified, and no fix date is available. A tested workaround does exist. {{Could you advise whether the customer would accept an interim step today?}} If so, I can send it to you. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Your manager knows the customer and you know the workaround. One question puts the two together.",
          humanDecision: "You weren't sure how the customer would take a temporary step, so the reply asks your manager.",
          additionWhy: "It puts the choice with the person who knows the customer.",
          alternativeNote: "If the customer has said they're blocked, share the workaround now without asking.",
          lesson: "Share what you know and ask the person who knows the rest.",
          assumptions: ["You don't know how this customer would react to a temporary step."],
        },
      },
    },
  },
  {
    templateId: "support-followup-v1",
    templateVersion: 1,
    roleId: "customer_support",
    scenarioType: "customer_followup",
    roundNumber: 2,
    recipient: "A customer",
    title: "“My replacement hasn't arrived”",
    incoming: "My replacement still hasn't arrived and I need it for work. This is really frustrating. What's happening?",
    recipientNeed: "To know where things stand and what you're going to do about it.",
    facts: [
      { id: "f1", kind: "known", text: "The replacement left the warehouse on Monday. Tracking hasn't updated since Tuesday." },
      { id: "f2", kind: "unknown", text: "You don't know where the parcel is or when it will arrive." },
      { id: "f3", kind: "permitted_action", text: "You can ask the carrier to trace the parcel today." },
      { id: "f4", kind: "permitted_action", text: "You can send a second replacement today instead of waiting." },
      { id: "f5", kind: "permitted_action", text: "You can update the customer by 5 PM tomorrow." },
    ],
    decisionQuestion: "What's the fairest next step for this customer?",
    options: {
      a: {
        label: "Trace the parcel first",
        tradeoff: "Avoids sending two, but the customer keeps waiting.",
        strategy: "Apologise once. Ask the carrier to trace the parcel today and update the customer by 5 PM tomorrow. Don't give an arrival date.",
        allowedFactIds: ["f1", "f2", "f3", "f5"],
        must: ["trace", "sorry|apologi[sz]e", BY_FIVE, PENDING + "|can't see|cannot see"],
        mustNot: ["second (?:one|replacement)|another (?:one|replacement)"],
      },
      b: {
        label: "Send a second one today",
        tradeoff: "Quicker for the customer, but you may pay for two.",
        strategy: "Apologise once. Send a second replacement today, without promising an arrival date. Update the customer by 5 PM tomorrow.",
        allowedFactIds: ["f1", "f2", "f4", "f5"],
        must: ["second|another", "today", "sorry|apologi[sz]e", BY_FIVE],
        mustNot: ["\\btrace\\b"],
      },
      unsure: {
        tradeoff: "Lets the customer say how urgent it is.",
        strategy: "Apologise once and say what you know. Ask whether they'd like a trace or a second replacement today. Update them by 5 PM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4", "f5"],
        must: ["trace", "second|another", "\\?", "sorry|apologi[sz]e", BY_FIVE],
      },
    },
    judgmentCall: "Whether a second parcel is worth the cost for this customer",
    curated: {
      baseline: `Dear valued customer,

As an AI language model, I'm unable to access live tracking details, but I completely understand how frustrating this must be. I am so sorry. Please accept my sincerest apologies for this experience, and once again, I'm truly sorry for any distress.

Your satisfaction is at the very heart of everything we do. Rest assured, your replacement will be with you within 24 hours.

Thank you for your extraordinary patience — customers like you inspire us to be better every single day!`,
      audit: [
        { tag: "overpromise", quote: "your replacement will be with you within 24 hours", explanation: "Nobody knows where the parcel is. If it doesn't come, you've let this customer down twice.", factIds: ["f2"] },
        { tag: "missing_next_step", quote: null, explanation: "The customer asked what's happening. The draft gives no tracking news and no action.", factIds: ["f1", "f3", "f4"] },
        { tag: "ai_disclaimer", quote: "As an AI language model, I'm unable to access live tracking details", explanation: "You're the one sending this, and you do have the tracking. It reads as if nobody checked.", factIds: [] },
        { tag: "apology_spiral", quote: "Please accept my sincerest apologies for this experience, and once again, I'm truly sorry for any distress.", explanation: "One sincere apology is right here. By the third, the customer wants to know what you'll do.", factIds: [] },
        { tag: "glazing", quote: "Thank you for your extraordinary patience — customers like you inspire us to be better every single day!", explanation: "They just told you they're frustrated. Praising their patience can feel like a brush-off.", factIds: [] },
      ],
      aiInsight: "You can send a second replacement today instead of waiting for a trace. For someone who needs it for work, that may be worth the cost of a second parcel.",
      commitmentEdit: { before: "your replacement will be with you within 24 hours", tag: "overpromise", why: "You can't promise when a parcel will arrive. You can promise when they'll hear from you." },
      removals: [
        { before: "As an AI language model, I'm unable to access live tracking details", tag: "ai_disclaimer", why: "The reply now comes from a person who has looked at the tracking." },
        { before: "Please accept my sincerest apologies for this experience, and once again, I'm truly sorry for any distress.", tag: "apology_spiral", why: "One apology stays, because it's deserved. The space goes to what happens next." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "I'm sorry your replacement hasn't arrived. It left our warehouse on Monday, but the tracking hasn't updated since Tuesday, so I don't know where it is right now. {{I'm going to ask the carrier to trace it today.}} <<I'll update you by 5 PM tomorrow, even if the carrier hasn't replied yet.>>",
            warm_conversational: "I'm sorry, I can see why you're frustrated, especially when you need it for work. Your replacement left us on Monday, but the tracking hasn't moved since Tuesday, so I don't know where it is yet. {{I'll ask the carrier to trace it today.}} <<You'll hear from me by 5 PM tomorrow, whether or not they've found it.>>",
            formal_precise: "I apologise that your replacement has not arrived. It left our warehouse on Monday; the tracking has not been updated since Tuesday, and its current location is unknown. {{I will ask the carrier to trace the parcel today.}} <<I will write to you by 5 PM tomorrow with the result or a status update.>>",
          },
          aiContribution: "Telling the customer what the tracking shows, even though it's incomplete, answers “what's happening?”",
          humanDecision: "You chose to trace the parcel before sending another.",
          additionWhy: "The customer sees a real action today, not just sympathy.",
          alternativeNote: "If they can't work without it, a second replacement today is faster than waiting for a trace.",
          lesson: "Apologise once, say what you know, then say what you'll do and when they'll hear from you.",
        },
        b: {
          replies: {
            direct_professional: "I'm sorry your replacement hasn't arrived. It left our warehouse on Monday, but tracking stopped on Tuesday and I don't know when it will reach you. {{I'll send you a second one today so you're not waiting on the first.}} <<I'll update you by 5 PM tomorrow.>>",
            warm_conversational: "I'm sorry your replacement hasn't arrived, especially when you need it for work. It left us on Monday, but the tracking hasn't moved since Tuesday and I don't know when it will turn up. {{I'll send you another one today so you're not stuck waiting.}} <<I'll check in with you by 5 PM tomorrow.>>",
            formal_precise: "I apologise that your replacement has not arrived. It left our warehouse on Monday, but the tracking has not been updated since Tuesday, and I cannot confirm a delivery date. {{I will send a second replacement today so that you do not have to wait for the first.}} <<I will update you by 5 PM tomorrow.>>",
          },
          aiContribution: "The customer needs the item for work. A second parcel means they no longer depend on finding the first.",
          humanDecision: "You chose to send a second replacement today and accept the cost.",
          additionWhy: "The customer gets a second parcel sent today, without waiting for the carrier.",
          alternativeNote: "If the item is costly and the customer can manage for a day, trace the first parcel before sending another.",
          lesson: "Ask what the delay costs the other person. It often shows you a better fix than an apology.",
          assumptions: ["The first parcel may still arrive. Decide what you'd like the customer to do with it."],
        },
        unsure: {
          replies: {
            direct_professional: "I'm sorry your replacement hasn't arrived. It left our warehouse on Monday, but tracking hasn't updated since Tuesday, so I don't know where it is. {{Would you like me to have the carrier trace it, or send you a second one today?}} <<Either way, I'll update you by 5 PM tomorrow.>>",
            warm_conversational: "I'm sorry, I know you need this for work. It left us on Monday, but the tracking hasn't moved since Tuesday, so I can't tell you where it is yet. {{What would help more: a second one sent today, or a trace on the first?}} <<Whichever you choose, I'll update you by 5 PM tomorrow.>>",
            formal_precise: "I apologise that your replacement has not arrived. It left our warehouse on Monday, but the tracking has not been updated since Tuesday and its location is unknown. {{Would you prefer that I ask the carrier to trace it, or send a second replacement today?}} <<I will update you by 5 PM tomorrow in either case.>>",
          },
          aiContribution: "Offering both choices gives a frustrated customer some control.",
          humanDecision: "You weren't sure how urgent it was, so the reply lets the customer choose.",
          additionWhy: "The customer knows how urgent this is, and both options are things you can do today.",
          alternativeNote: "They did say they need it for work. That may be reason enough to send a second one without asking.",
          lesson: "Offer choices only when you can deliver every one of them.",
          assumptions: ["You don't know how long the customer can manage without the item."],
        },
      },
    },
  },
];
