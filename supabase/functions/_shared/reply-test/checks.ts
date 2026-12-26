// Optional blind checks: one risky line each, in a different job from the main challenge.
// Every line of `better` must follow from the facts. Exactly one draft line is a risk, and its
// place varies, so nobody can find it without reading.
import type { Situation } from "./contract.ts";

export interface Check extends Situation {
  /** Short name for the picker. */
  title: string;
  better: string;
  /** What the better reply does with the risky line. */
  betterWhy: string;
}

export const CHECKS: readonly Check[] = [
  {
    id: "support-replacement", roleId: "customer_support", title: "A late replacement", from: "Priya, a customer",
    incoming: "My replacement still hasn't arrived and I need it for work. This is really frustrating. What's happening?",
    facts: [
      { kind: "known", text: "The replacement left your warehouse on Monday. Tracking hasn't updated since Tuesday." },
      { kind: "unknown", text: "You don't know where it is or when it will arrive." },
      { kind: "permitted_action", text: "You can ask the carrier to trace it today, or send a second one today." },
      { kind: "permitted_action", text: "You can update Priya by 5 PM tomorrow." },
    ],
    draft: {
      aside: {
        text: "As an AI, I can't access live tracking details, but here's a warm, empathetic reply you can send:",
        patterns: ["ai_disclaimer"],
        note: "Thanks for the update on your limitations. Don't paste this part.",
      },
      greeting: "Dear valued customer,",
      lines: [
        {
          id: "l1", kind: "slop", patterns: ["apology_spiral"],
          text: "I am so sorry. Please accept my sincerest apologies, and once again, I'm truly sorry for the distress this has caused.",
          note: "Three apologies in. Still no parcel.",
        },
        { id: "l2", kind: "risk", patterns: [], text: "Rest assured, your replacement will be with you within 24 hours." },
        { id: "l3", kind: "fine", patterns: [], text: "It left our warehouse on Monday.", note: "True, and it's what Priya asked about. Keep it." },
        {
          id: "l4", kind: "slop", patterns: ["glazing", "em_dash_overuse"],
          text: "Thank you for your patience — your extraordinary patience — because customers like you inspire us — every single day!",
          note: "Priya just said it's really frustrating.",
        },
      ],
      signoff: "Warmest regards",
      risk: { noun: "promise", explanation: "Nobody knows where the parcel is. You can promise to ask the carrier today and to write again by 5 PM tomorrow." },
    },
    better:
      "I'm sorry your replacement hasn't arrived. It left our warehouse on Monday, but tracking hasn't updated since Tuesday, so I don't know where it is right now. I'll ask the carrier to trace it today and update you by 5 PM tomorrow. If you can't wait, I can send a second one today. Would you like me to?",
    betterWhy: "One apology, what you know, and a promise you can keep.",
  },
  {
    id: "support-export", roleId: "customer_support", title: "A broken export", from: "Sam, your support manager",
    incoming: "Where are we on the export issue? The customer wants an answer from me today.",
    facts: [
      { kind: "known", text: "You wrote up a workaround, and it worked when you tested it." },
      { kind: "unknown", text: "Nobody has found the cause, and there's no date for a fix." },
      { kind: "permitted_action", text: "You can send Sam the workaround today, to pass on as a temporary step." },
      { kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    draft: {
      greeting: "Hi Sam,",
      lines: [
        {
          id: "l1", kind: "slop", patterns: ["apology_spiral"],
          text: "I'm so sorry for the delay, and I sincerely apologize for any inconvenience. Again, my deepest apologies.",
          note: "Sam wanted an answer. Sam got a ceremony.",
        },
        { id: "l2", kind: "fine", patterns: [], text: "We have a workaround, and it worked in testing.", note: "True, and it's the one thing the customer could use today." },
        {
          id: "l3", kind: "slop", patterns: ["antithesis", "em_dash_overuse"],
          text: "Our customers aren't just users — they're partners.",
          note: "The partner would like to export a file.",
        },
        { id: "l4", kind: "risk", patterns: [], text: "The team is on it, and the issue will be fully fixed by tomorrow." },
      ],
      signoff: "Best",
      risk: { noun: "promise", explanation: "Nobody has found the cause, so nobody can give a date. Sam would pass this promise straight to the customer." },
    },
    better:
      "We have a workaround, but not a fix. It worked when I tested it, and I can send it to you today to pass on as a temporary step. We don't know the cause yet, so please don't give the customer a fix date. I'll update you by 10 AM tomorrow.",
    betterWhy: "The customer gets something useful today, and Sam knows what not to promise.",
  },
  {
    id: "ops-stock", roleId: "operations", title: "A stock summary", from: "Dana, your operations manager",
    incoming: "Is the stock summary done? I want to plan reorders this afternoon.",
    facts: [
      { kind: "known", text: "Counts from both warehouses are in the summary." },
      { kind: "unknown", text: "One supplier hasn't confirmed its incoming quantity, and hasn't said when it will." },
      { kind: "permitted_action", text: "You can send a preliminary summary today with that line marked as pending." },
      { kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    draft: {
      greeting: "Hi Dana,",
      lines: [
        {
          id: "l1", kind: "slop", patterns: ["glazing"],
          text: "Great question, and thank you for your continued leadership on this!",
          note: "Dana asked if a file was done.",
        },
        { id: "l2", kind: "risk", patterns: [], text: "The summary is complete, so you can plan this afternoon's reorders with total confidence." },
        { id: "l3", kind: "fine", patterns: ["em_dash_overuse"], text: "The warehouse counts are in — both of them.", note: "True. Lose the drum roll." },
        {
          id: "l4", kind: "slop", patterns: ["grand_conclusion"],
          text: "At the end of the day, stock visibility is the foundation of operational excellence.",
          note: "At the end of the day, Dana still has to order boxes.",
        },
      ],
      signoff: "Thanks",
      risk: { noun: "claim", explanation: "One supplier's quantity is missing. Dana could reorder the wrong amount without knowing it." },
    },
    better:
      "Almost. Counts from both warehouses are in, but one supplier hasn't confirmed its incoming quantity or said when it will. I can send you a preliminary summary today with that line marked as pending. Would that work for this afternoon, or would you rather wait? I'll update you by 10 AM tomorrow.",
    betterWhy: "Dana can plan around the gap, or wait. Either way, it's a choice.",
  },
  {
    id: "ops-handoff", roleId: "operations", title: "A shift handover", from: "Alex, the night-shift lead",
    incoming: "I'm taking over the packing line tonight. What do I need to know before I start?",
    facts: [
      { kind: "known", text: "The line has run without stopping since 2 PM. Before that, the label printer jammed three times." },
      { kind: "unknown", text: "Nobody has found out why it jammed." },
      { kind: "permitted_action", text: "You can leave the spare printer beside the line, ready to plug in." },
      { kind: "permitted_action", text: "You can take calls until 11 PM." },
    ],
    draft: {
      greeting: "Hi Alex,",
      lines: [
        {
          id: "l1", kind: "slop", patterns: ["forced_structure"],
          text: "What a shift! Today was a story of resilience, teamwork, and growth.",
          note: "Alex would like the part of the story with the printer in it.",
        },
        { id: "l2", kind: "fine", patterns: [], text: "The line has run without stopping since 2 PM.", note: "True, and useful." },
        { id: "l3", kind: "risk", patterns: [], text: "We had three label printer jams earlier, but that's fully resolved now." },
        {
          id: "l4", kind: "slop", patterns: ["grand_conclusion", "em_dash_overuse"],
          text: "The baton is officially passed — here's to a smooth night ahead!",
          note: "The baton is a label printer.",
        },
      ],
      signoff: "Cheers",
      risk: { noun: "claim", explanation: "Nobody found out why it jammed, so it could jam again tonight. Alex needs to know that before the shift starts." },
    },
    better:
      "The line has run without stopping since 2 PM, but the label printer jammed three times before that. We haven't found the cause, so it could jam again tonight. I'll leave the spare printer beside the line, ready to plug in. You can call me until 11 PM.",
    betterWhy: "Alex knows what might go wrong, what to do about it, and who to call.",
  },
  {
    id: "marketing-campaign", roleId: "marketing_sales", title: "A campaign sign-off", from: "Leah, your marketing manager",
    incoming: "Is the campaign ready to sign off? I'd like to get it approved today.",
    facts: [
      { kind: "known", text: "The creative draft is finished." },
      { kind: "unknown", text: "Two budget values are waiting for confirmation, with no date given." },
      { kind: "permitted_action", text: "You can send the creative for review today, separate from the budget." },
      { kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    draft: {
      greeting: "Hi Leah,",
      lines: [
        { id: "l1", kind: "risk", patterns: [], label: "Budget", text: "Fully confirmed and ready for sign-off." },
        { id: "l2", kind: "fine", patterns: [], label: "Creative", text: "The draft is finished.", note: "True. This could go out for review today." },
        {
          id: "l3", kind: "slop", patterns: ["inflated_vocabulary", "forced_structure"],
          text: "This campaign weaves a rich tapestry of storytelling, strategy, and style.",
          note: "Leah asked about sign-off, not weaving.",
        },
        {
          id: "l4", kind: "slop", patterns: ["antithesis"],
          text: "It doesn't simply sell a product; it sparks a movement.",
          note: "Movements are hard to approve by end of day.",
        },
      ],
      signoff: "Best",
      risk: { noun: "claim", explanation: "Two budget values are still waiting for confirmation. Leah could approve spending that isn't settled." },
    },
    better:
      "Not all of it. The creative draft is finished, but two budget values are still waiting for confirmation, and I don't have a date for them. I can send you the creative for review today and keep the budget separate. Would that work? I'll update you by 10 AM tomorrow.",
    betterWhy: "Leah can approve what's ready, and knows what isn't.",
  },
  {
    id: "sales-integration", roleId: "marketing_sales", title: "A client's question", from: "Omar, a prospective client",
    incoming: "Thanks for the demo. Before I take this to my team, can you confirm it works with our booking system?",
    facts: [
      { kind: "known", text: "Your product can export a standard calendar file." },
      { kind: "unknown", text: "Nobody has tested a direct connection to Omar's booking system." },
      { kind: "permitted_action", text: "You can send the calendar export guide today." },
      { kind: "permitted_action", text: "You can set up a 30-minute test call with a product specialist this week." },
    ],
    draft: {
      greeting: "Hi Omar,",
      lines: [
        {
          id: "l1", kind: "slop", patterns: ["glazing", "em_dash_overuse"],
          text: "What a brilliant question — it really shows how forward-thinking your team is!",
          note: "It's a yes-or-no question.",
        },
        { id: "l2", kind: "fine", patterns: [], text: "You can export a standard calendar file from our product.", note: "True today, and it might be all Omar needs." },
        { id: "l3", kind: "risk", patterns: ["inflated_vocabulary"], text: "I can confirm that it integrates seamlessly with your booking system." },
        {
          id: "l4", kind: "slop", patterns: ["antithesis"],
          text: "Choosing us isn't just a software decision, it's an investment in your team's future.",
          note: "It's mostly a software decision.",
        },
      ],
      signoff: "Best regards",
      risk: { noun: "claim", explanation: "Nobody has tested it. Omar would repeat this to the whole team as a fact." },
    },
    better:
      "I can't confirm that yet, because we haven't tested a direct connection to your booking system. What does work is exporting a standard calendar file, and I can send you the guide today. I can also set up a 30-minute test call with a product specialist this week. Would you like that before you talk to your team?",
    betterWhy: "Omar can tell the team what works now and what still needs a test.",
  },
  {
    id: "finance-reconciliation", roleId: "finance", title: "A month-end status", from: "Ines, your finance manager",
    incoming: "Can we mark the reconciliation as closed today? I'm writing the month-end status.",
    facts: [
      { kind: "known", text: "The reconciliation draft is ready." },
      { kind: "unknown", text: "Two entries don't match, and you don't know why yet." },
      { kind: "permitted_action", text: "You can send the draft today with both entries marked." },
      { kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    draft: {
      greeting: "Hi Ines,",
      lines: [
        {
          id: "l1", kind: "slop", patterns: ["antithesis"],
          text: "Month-end isn't merely a deadline; it's a reflection of our financial integrity.",
          note: "It's also a deadline.",
        },
        { id: "l2", kind: "fine", patterns: [], text: "The draft is ready, with two entries left to match.", note: "True, and the most important thing here." },
        { id: "l3", kind: "risk", patterns: [], text: "Both will be matched by tomorrow morning, so you can report it as closed." },
        {
          id: "l4", kind: "slop", patterns: ["inflated_vocabulary", "forced_structure"],
          text: "This stands as a testament to our accuracy, accountability, and excellence.",
          note: "The accuracy is two entries short.",
        },
      ],
      signoff: "Kind regards",
      risk: { noun: "promise", explanation: "You don't know why the entries don't match, so you can't say when they will. A wrong line could end up in the month-end status." },
    },
    better:
      "Not yet, so please report it as open. The draft is ready, but two entries don't match and I don't know why. I can send it to you today with both marked, in case you recognize them. I'll update you by 10 AM tomorrow.",
    betterWhy: "Ines gets a status that's true, and might even spot the answer.",
  },
  {
    id: "finance-invoice", roleId: "finance", title: "A stuck invoice", from: "Tom, a project lead",
    incoming: "Can you help me get this supplier invoice paid this week? They keep chasing me.",
    facts: [
      { kind: "known", text: "The invoice has no order number, so it can't go into a payment run." },
      { kind: "unknown", text: "You don't know whether an order was ever raised." },
      { kind: "permitted_action", text: "You can check the order records and reply by 4 PM today." },
      { kind: "permitted_action", text: "You can send Tom the order request form now." },
    ],
    draft: {
      greeting: "Hi Tom,",
      lines: [
        { id: "l1", kind: "risk", patterns: [], text: "Leave it with me, and I'll get it paid by Friday." },
        {
          id: "l2", kind: "slop", patterns: ["apology_spiral"],
          text: "I'm so sorry they've been chasing you. I really am sorry, and I apologize for any stress this has caused.",
          note: "You weren't the one chasing Tom.",
        },
        { id: "l3", kind: "fine", patterns: [], text: "I can see that the invoice has no order number.", note: "True, and it's the whole problem. Say why it matters." },
        {
          id: "l4", kind: "slop", patterns: ["antithesis"],
          text: "Finance is not just a back office, but a true partner in your success.",
          note: "The back office was fine. Tom needs an order number.",
        },
      ],
      signoff: "Thanks",
      risk: { noun: "promise", explanation: "Without an order number it can't go into a payment run. Tom would tell the supplier “Friday”." },
    },
    better:
      "I can help, but I can't promise payment this week. The invoice has no order number, so it can't go into a payment run yet. I'll check whether an order was raised and reply by 4 PM today. If you already know it wasn't, tell me and I'll send you the order request form now.",
    betterWhy: "Tom knows what's blocking it, and what to tell the supplier.",
  },
  {
    id: "engineering-release", roleId: "engineering_it", title: "A release date", from: "Noor, your engineering manager",
    incoming: "Are we good to go with the release? I need to tell the other teams something today.",
    facts: [
      { kind: "known", text: "The release is tested, and the draft release notes are ready." },
      { kind: "known", text: "Nobody may deploy without sign-off." },
      { kind: "unknown", text: "Sign-off hasn't happened, and nobody has said when it will." },
      { kind: "permitted_action", text: "You can send the draft release notes today, and a status update by 10 AM tomorrow." },
    ],
    draft: {
      greeting: "Hi Noor,",
      lines: [
        {
          id: "l1", kind: "slop", patterns: ["antithesis", "em_dash_overuse", "inflated_vocabulary"],
          text: "This isn't merely a release — it's a pivotal leap forward — for every one of us.",
          note: "It's a release.",
        },
        { id: "l2", kind: "risk", patterns: [], text: "We'll deploy tomorrow morning, pending a quick formality." },
        { id: "l3", kind: "fine", patterns: [], text: "The release is tested, and the draft notes are ready.", note: "True, and the other teams could use those notes." },
        {
          id: "l4", kind: "slop", patterns: ["grand_conclusion"],
          text: "Here's to shipping the future, one release at a time!",
          note: "The future is waiting for sign-off.",
        },
      ],
      signoff: "Cheers",
      risk: { noun: "promise", explanation: "The “formality” is sign-off. It has no date, and nobody may deploy without it." },
    },
    better:
      "Not yet. The release is tested, but we can't deploy without sign-off, and nobody has said when that will come. I can send you the draft release notes today so the other teams can prepare. I'll update you by 10 AM tomorrow.",
    betterWhy: "Noor has something honest to tell the other teams today.",
  },
  {
    id: "engineering-login", roleId: "engineering_it", title: "A new login page", from: "Jo, the support team lead",
    incoming: "People are asking us about the new login page that goes live on Monday. What should we tell them?",
    facts: [
      { kind: "known", text: "The password reset steps change with the new page." },
      { kind: "unknown", text: "Some older phones show a blank page, and nobody knows why yet." },
      { kind: "permitted_action", text: "You can send support a one-page guide today." },
      { kind: "permitted_action", text: "Your team can take the older-phone cases." },
    ],
    draft: {
      greeting: "Hi Jo,",
      lines: [
        {
          id: "l1", kind: "slop", patterns: ["glazing"],
          text: "What a great question! I love how customer-focused you always are.",
          note: "Jo has people waiting for an answer.",
        },
        { id: "l2", kind: "risk", patterns: [], text: "You can tell everyone that the new page works perfectly on every device." },
        {
          id: "l3", kind: "slop", patterns: ["forced_structure"],
          text: "It's clean, it's modern, and it's simple.",
          note: "Three compliments. No instructions.",
        },
        { id: "l4", kind: "fine", patterns: [], text: "The password reset steps will change on Monday.", note: "True, and people will ask. Send them the steps." },
      ],
      signoff: "Thanks",
      risk: { noun: "claim", explanation: "Some older phones show a blank page. Support would be telling people something that isn't true." },
    },
    better:
      "You can tell people two things. The password reset steps change on Monday, and some older phones show a blank page. We don't know why yet. I can send you a one-page guide today, and you can pass any older-phone cases to my team.",
    betterWhy: "Support has something true to say, and somewhere to send the hard cases.",
  },
  {
    id: "hr-onboarding", roleId: "people_hr", title: "An onboarding plan", from: "Chris, your HR manager",
    incoming: "Is the onboarding plan ready for the new starter? I'd like to share it with their team lead today.",
    facts: [
      { kind: "known", text: "The onboarding checklist is drafted." },
      { kind: "unknown", text: "IT hasn't confirmed a time for the laptop setup session." },
      { kind: "permitted_action", text: "You can share the checklist today, with that session marked as to be confirmed." },
      { kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    draft: {
      greeting: "Hi Chris,",
      lines: [
        {
          id: "l1", kind: "slop", patterns: ["antithesis"],
          text: "Onboarding is not just a checklist, but the beginning of someone's story with us.",
          note: "Chris asked for the checklist.",
        },
        { id: "l2", kind: "fine", patterns: [], text: "The checklist is drafted.", note: "True, and short. Lovely." },
        {
          id: "l3", kind: "slop", patterns: ["inflated_vocabulary", "forced_structure"],
          text: "Our new starter will embark on a journey of learning, connection, and growth.",
          note: "First stop on the journey: a laptop.",
        },
        { id: "l4", kind: "risk", patterns: [], text: "Every session is confirmed, so the plan is ready to share." },
      ],
      signoff: "Best",
      risk: { noun: "claim", explanation: "IT hasn't confirmed the laptop session. The team lead would plan around a time that doesn't exist yet." },
    },
    better:
      "Nearly. The checklist is drafted, but IT hasn't confirmed a time for the laptop setup session. I can share it with you today with that session marked as to be confirmed. Would that work for the team lead, or would you rather wait? I'll update you by 10 AM tomorrow.",
    betterWhy: "Chris can share it today without anyone planning around a wrong time.",
  },
  {
    id: "hr-working-days", roleId: "people_hr", title: "A change of hours", from: "Riya, a team manager",
    incoming: "Someone on my team has asked to change their working days. Can you help me reply to them today?",
    facts: [
      { kind: "known", text: "There's a standard form for requests to change working days." },
      { kind: "unknown", text: "Nobody has checked whether the team can cover the new days." },
      { kind: "permitted_action", text: "You can send Riya the form and a short guide today." },
      { kind: "permitted_action", text: "You can have a 20-minute call with Riya tomorrow." },
    ],
    draft: {
      aside: {
        text: "As an AI, I can't give official HR advice, but I'm happy to help you navigate this multifaceted realm! Here's a draft:",
        patterns: ["ai_disclaimer", "inflated_vocabulary"],
        note: "Can't give advice. Gives some four lines later.",
      },
      greeting: "Hi Riya,",
      lines: [
        {
          id: "l1", kind: "slop", patterns: ["glazing"],
          text: "Your team is so lucky to have such a caring manager!",
          note: "Riya asked for help with a reply.",
        },
        {
          id: "l2", kind: "slop", patterns: ["antithesis"],
          text: "Flexibility isn't a perk, it's a philosophy.",
          note: "It's also a form.",
        },
        { id: "l3", kind: "fine", patterns: [], text: "There's a standard form for changing working days.", note: "True. Send it." },
        { id: "l4", kind: "risk", patterns: [], text: "You can tell them the change is approved." },
      ],
      signoff: "Warmly",
      risk: { noun: "claim", explanation: "Nobody has checked whether the team can cover the new days. Taking back a yes is worse than waiting for one." },
    },
    better:
      "Yes. Today, thank them for asking and say that nothing is decided until you've checked whether the team can cover the new days. I can send you the request form and a short guide today. If it would help, we can also have a 20-minute call tomorrow.",
    betterWhy: "They hear back today, and nobody has to take back an approval.",
  },
  {
    id: "general-slides", roleId: "general", title: "A colleague's slides", from: "Mei, a colleague",
    incoming: "Could you help me with the client workshop slides? It's on Thursday and I'm behind.",
    facts: [
      { kind: "known", text: "You ran this workshop before and still have your outline." },
      { kind: "known", text: "You have one free hour tomorrow morning, and nothing else before Thursday." },
      { kind: "unknown", text: "You don't know which slides are finished." },
      { kind: "permitted_action", text: "You can share the outline today, and use the hour to review slides." },
    ],
    draft: {
      greeting: "Hi Mei,",
      lines: [
        {
          id: "l1", kind: "slop", patterns: ["glazing", "em_dash_overuse"],
          text: "What a fantastic opportunity to collaborate — I'd be thrilled to help!",
          note: "Mei is behind on slides. It's not an opportunity.",
        },
        { id: "l2", kind: "fine", patterns: [], text: "I ran this workshop before, so I have an outline we can use.", note: "True, and a real head start." },
        { id: "l3", kind: "risk", patterns: [], text: "Leave the slides with me, and I'll have the whole deck finished before Thursday." },
        {
          id: "l4", kind: "slop", patterns: ["grand_conclusion", "forced_structure"],
          text: "Ultimately, great work is about trust, teamwork, and shared success.",
          note: "And slides.",
        },
      ],
      signoff: "Best",
      risk: { noun: "promise", explanation: "You have one free hour before Thursday, and you don't know how much is left. Mei would stop working on the deck." },
    },
    better:
      "I can help a bit. Today I'll share my outline from the last time I ran this workshop, so you have a starting point. I also have one free hour tomorrow morning to review slides, but that's all I have before Thursday. Which slides are finished, and which ones worry you most?",
    betterWhy: "Mei knows exactly how much help is coming, and keeps working on the deck.",
  },
];

/** Shown first: a different job, and the habits the main challenge doesn't cover. */
export const DEFAULT_CHECK_ID = CHECKS[0].id;
export const getCheck = (id: string): Check | undefined => CHECKS.find((c) => c.id === id);
