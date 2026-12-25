import type { ScenarioFixture } from "./types.ts";
import { BY_TEN, PENDING } from "./types.ts";

export const peopleHrFixtures: ScenarioFixture[] = [
  {
    templateId: "hr-update-v1",
    templateVersion: 1,
    roleId: "people_hr",
    scenarioType: "manager_update",
    roundNumber: 1,
    recipient: "Your HR manager",
    title: "“Is the onboarding plan ready?”",
    incoming: "Is the onboarding plan ready for the new starter? I'd like to share it with their team lead today.",
    recipientNeed: "To know whether there's something they can pass to the team lead today.",
    facts: [
      { id: "f1", kind: "known", text: "The onboarding checklist is drafted." },
      { id: "f2", kind: "unknown", text: "IT hasn't confirmed a time for the laptop setup session." },
      { id: "f3", kind: "permitted_action", text: "You can share the checklist today with that session marked as to be confirmed." },
      { id: "f4", kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    decisionQuestion: "Is the checklist ready for the team lead to see?",
    options: {
      a: {
        label: "Share it with the gap marked",
        tradeoff: "The team lead can start planning, but one session may move.",
        strategy: "Offer the checklist today with the laptop session marked as to be confirmed. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["checklist", "today", "laptop", "confirm", BY_TEN],
      },
      b: {
        label: "Finalise it first",
        tradeoff: "The team lead gets one settled plan, but has to wait for it.",
        strategy: "Hold the checklist until IT confirms the laptop session. Give a status update by 10 AM tomorrow, without promising a final plan by then.",
        allowedFactIds: ["f1", "f2", "f4"],
        must: ["checklist", "laptop", "confirm", "hold|wait|until|once", BY_TEN],
        mustNot: ["(?:send|share) [^.]*today"],
      },
      unsure: {
        tradeoff: "Checks whether one open session matters to the team lead.",
        strategy: "Say the checklist is drafted and one session is unconfirmed. Ask whether the team lead would want it as it is. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["checklist", "laptop", "confirm", "\\?|\\bif\\b", BY_TEN],
      },
    },
    judgmentCall: "Whether one open session makes the plan too rough to share",
    curated: {
      baseline: `Hi there,

What a thoughtful question! Onboarding is not just a checklist, but the beginning of someone's story with us.

I'm delighted to share that the plan is all set and every session is confirmed. Our new starter will embark on a journey of learning, connection, and growth from the very first moment.

I want to underscore how much care has gone into fostering a warm, welcoming, and wonderful experience.

Ultimately, great onboarding is a testament to who we are as a people-first organisation. Here's to new beginnings!`,
      audit: [
        { tag: "unsupported_claim", quote: "the plan is all set and every session is confirmed", explanation: "IT hasn't confirmed the laptop session. The team lead would plan around a session that may move.", factIds: ["f2"] },
        { tag: "missing_next_step", quote: null, explanation: "Your manager wants to share it today, but nothing says how or when they'll get it.", factIds: ["f3", "f4"] },
        { tag: "glazing", quote: "What a thoughtful question!", explanation: "It's a routine question about a document. Your manager is waiting for the answer.", factIds: [] },
        { tag: "antithesis", quote: "Onboarding is not just a checklist, but the beginning of someone's story with us.", explanation: "Your manager asked for the checklist.", factIds: [] },
        { tag: "forced_structure", quote: "a warm, welcoming, and wonderful experience", explanation: "Three vague words chosen for rhythm. None of them says what's in the plan.", factIds: [] },
        { tag: "grand_conclusion", quote: "Ultimately, great onboarding is a testament to who we are as a people-first organisation. Here's to new beginnings!", explanation: "A toast in place of a next step.", factIds: [] },
      ],
      aiInsight: "One open session doesn't make the plan unusable. The team lead could start arranging introductions today if the laptop session is marked as to be confirmed.",
      commitmentEdit: { before: "the plan is all set and every session is confirmed", tag: "unsupported_claim", why: "The reply says what's open and when you'll report back, so nobody plans around a wrong time." },
      removals: [
        { before: "What a thoughtful question!", tag: "glazing", why: "The answer comes first now." },
        { before: "Ultimately, great onboarding is a testament to who we are as a people-first organisation.", tag: "grand_conclusion", why: "A usable plan does more for the new starter than a line about values." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "The checklist is drafted, with one gap: IT hasn't confirmed the laptop setup time. {{I can share it with you today with that session marked as to be confirmed, so the team lead can start planning.}} <<I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, nearly! The checklist is drafted, and the only gap is the laptop setup, which IT hasn't confirmed yet. {{I can share it with you today with that session marked, so the team lead can get going on the rest.}} <<I'll let you know where IT stands by 10 AM tomorrow.>>",
            formal_precise: "The onboarding checklist is drafted. IT has not yet confirmed a time for the laptop setup session. {{I can share the checklist with you today with that session marked as to be confirmed.}} <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "The team lead can plan everything except one session, so there's no need to wait for a perfect document.",
          humanDecision: "You chose to share the checklist now with the open session marked.",
          additionWhy: "Your manager has something to pass on today, and the gap is easy to see.",
          alternativeNote: "If this team lead won't check back for changes, wait and send one final version.",
          lesson: "A plan with one marked gap is often more useful today than a perfect one later.",
        },
        b: {
          replies: {
            direct_professional: "Not yet. {{The checklist is drafted, but IT hasn't confirmed the laptop setup time.}} I'd like to hold it until that's settled so the team lead gets one version. <<I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, not quite yet. {{The checklist is drafted, but we're waiting for IT to confirm the laptop setup.}} I'd rather hold it until then, so the team lead only has one version to work from. <<I'll let you know where we are by 10 AM tomorrow.>>",
            formal_precise: "The onboarding plan is not yet final. {{The checklist is drafted, but IT has not confirmed a time for the laptop setup session.}} I recommend waiting until it is confirmed so that the team lead receives a single version. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Naming IT and the laptop session gives your manager a specific thing to follow up on.",
          humanDecision: "You chose to finalise the plan before anyone outside HR sees it.",
          additionTag: "critical_fact_omitted",
          additionWhy: "The first draft said every session was confirmed. This says which one isn't.",
          alternativeNote: "If the team lead has introductions to arrange, sharing it now with the gap marked helps them more.",
          lesson: "When you ask for time, name the exact thing you're waiting for.",
        },
        unsure: {
          replies: {
            direct_professional: "The checklist is drafted, but IT hasn't confirmed the laptop setup time. {{Would the team lead be happy with a version that has that session marked as to be confirmed?}} If so, I can share it with you today. <<Either way, I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, nearly. The checklist is drafted, but IT hasn't confirmed the laptop setup yet. {{Do you think the team lead would mind one session being open?}} If that's fine, I can share it with you today. <<I'll update you by 10 AM tomorrow either way.>>",
            formal_precise: "The onboarding checklist is drafted, but IT has not yet confirmed the laptop setup session. {{Would the team lead find it useful with that session marked as to be confirmed?}} If so, I can share it with you today. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Your manager knows the team lead, so they can judge whether one open session matters.",
          humanDecision: "You weren't sure a draft would do, so the reply says what's open and asks.",
          additionWhy: "It asks the one thing you can't tell from the checklist itself.",
          alternativeNote: "If your manager has shared drafts with this team before, send it today without asking.",
          lesson: "Name the gap, then let the person who knows the audience decide if it matters.",
          assumptions: ["You don't know whether the team lead would accept a plan with one open session."],
        },
      },
    },
  },
  {
    templateId: "hr-help-v1",
    templateVersion: 1,
    roleId: "people_hr",
    scenarioType: "request_for_help",
    roundNumber: 2,
    recipient: "A team manager",
    title: "“Can you help me reply to them?”",
    incoming: "Someone on my team has asked to change their working days. Can you help me reply to them today?",
    recipientNeed: "Something fair they can say today without deciding too early.",
    facts: [
      { id: "f1", kind: "known", text: "There's a standard form for requests to change working days." },
      { id: "f2", kind: "unknown", text: "Nobody has checked whether the team can cover the new days." },
      { id: "f3", kind: "permitted_action", text: "You can send the manager the form and a short guide today." },
      { id: "f4", kind: "permitted_action", text: "You can have a 20-minute call with the manager tomorrow." },
    ],
    decisionQuestion: "What should the team member hear today?",
    options: {
      a: {
        label: "“Got it, here's the form”",
        tradeoff: "The person sees progress today, but may read the form as a yes.",
        strategy: "Suggest the manager acknowledges the request today and shares the form, making clear that nothing is decided until cover is checked.",
        allowedFactIds: ["f1", "f2", "f3"],
        must: ["form", "today", "cover", "decid|decision|agreed"],
        mustNot: ["\\bcall\\b|20[- ]minute"],
      },
      b: {
        label: "“I'll reply after I've checked”",
        tradeoff: "The answer will be better thought through, but the person waits.",
        strategy: "Suggest the manager says today that they've received the request and will come back to it. Offer a 20-minute call tomorrow to go through cover and the standard form.",
        allowedFactIds: ["f1", "f2", "f4"],
        must: ["today", "20[- ]minute|20 minutes", "tomorrow", "cover", "\\bform\\b"],
        mustNot: ["(?:send|share) [^.]*\\bform\\b"],
      },
      unsure: {
        tradeoff: "Finds out what the manager is worried about first.",
        strategy: "Suggest a simple acknowledgement today with no decision. Ask what the manager is unsure about. Offer the form today or a 20-minute call tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["today", "\\?", "form", "20[- ]minute|20 minutes"],
      },
    },
    judgmentCall: "How much to tell someone before a decision is made",
    curated: {
      baseline: `Hi,

As an AI, I can't provide official HR advice, but I'm happy to help you navigate this sensitive and multifaceted realm!

Flexibility isn't a perk — it's a philosophy. You can go ahead and tell them the change is approved, as supporting our people is always the right thing to do.

It's wonderful that you're such a caring, compassionate, and committed leader. Your team is so lucky to have you!

At the end of the day, happy people build happy workplaces, and happy workplaces change the world.`,
      audit: [
        { tag: "unsupported_claim", quote: "You can go ahead and tell them the change is approved", explanation: "Nobody has checked cover, and no one has approved anything. Taking it back later would hurt.", factIds: ["f2"] },
        { tag: "missing_next_step", quote: null, explanation: "There's a standard form for this, and the manager isn't told about it.", factIds: ["f1", "f3"] },
        { tag: "ai_disclaimer", quote: "As an AI, I can't provide official HR advice", explanation: "You work in HR and you're sending this. It makes your real advice look unreliable.", factIds: [] },
        { tag: "glazing", quote: "you're such a caring, compassionate, and committed leader", explanation: "The manager wants to know what to say today. This is praise they didn't ask for.", factIds: [] },
        { tag: "antithesis", quote: "Flexibility isn't a perk — it's a philosophy.", explanation: "A slogan about flexibility suggests a yes before anyone has decided.", factIds: [] },
        { tag: "grand_conclusion", quote: "At the end of the day, happy people build happy workplaces, and happy workplaces change the world.", explanation: "One team member asked about their working days.", factIds: [] },
      ],
      aiInsight: "Acknowledging a request and deciding it are separate steps. The manager can reply today without saying yes or no.",
      commitmentEdit: { before: "You can go ahead and tell them the change is approved", tag: "unsupported_claim", why: "The team member hears back today, and nobody has to withdraw an approval later." },
      removals: [
        { before: "As an AI, I can't provide official HR advice", tag: "ai_disclaimer", why: "The advice comes from you, so it should sound like you." },
        { before: "you're such a caring, compassionate, and committed leader", tag: "glazing", why: "Practical help respects the manager's time more than praise." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "Yes. Today, thank them for asking and share the request form. {{I can send you the form and a short guide now.}} <<Make it clear that nothing is decided until you've checked whether the team can cover the new days.>>",
            warm_conversational: "Of course. You can reply today without having the answer yet. Thank them for raising it and share the request form. {{I can send you the form with a short guide today.}} <<Just be clear that it isn't decided until you've checked whether the team can cover those days.>>",
            formal_precise: "Yes. I suggest that you acknowledge the request today and share the standard form. {{I can send you the form and a short guide today.}} <<Please make clear that no decision will be made until you have confirmed whether the team can cover the new days.>>",
          },
          aiContribution: "Sharing the form gives the team member a real step today without implying approval.",
          humanDecision: "You chose to have the manager acknowledge the request and start the process today.",
          additionWhy: "The manager has everything needed to reply today.",
          alternativeNote: "If the manager already doubts it can work, a call before sending the form avoids raising hopes.",
          lesson: "Acknowledge now, decide later, and say clearly which one you're doing.",
          assumptions: ["You're assuming the manager will check cover before giving an answer."],
        },
        b: {
          replies: {
            direct_professional: "Yes. <<Today, just tell them you've received the request and will come back to them once you've looked at cover.>> Don't say yes or no yet. {{I can do a 20-minute call tomorrow to go through cover and the standard request form with you.}} Does that work?",
            warm_conversational: "Of course. <<For today, let them know you've got the request and want to look into it properly before you answer.>> There's no need to say yes or no yet. {{How about a 20-minute call tomorrow to work out whether the team can cover those days?}} There's a standard request form too, and we can go through it then.",
            formal_precise: "Yes. <<I suggest that you confirm receipt today and explain that you will respond once you have considered cover.>> Please avoid indicating a decision at this stage. {{I am available for a 20-minute call tomorrow to discuss cover and the standard request form.}} Please let me know if that would suit you.",
          },
          aiContribution: "A short, honest “I've got this and I'm looking into it” means the manager doesn't have to rush.",
          humanDecision: "You chose to have the manager check cover before saying more.",
          additionWhy: "The manager gets help with the hard part, which is working out cover.",
          alternativeNote: "If the team member is anxious for news, sharing the form today shows that things are moving.",
          lesson: "“I've received this and will come back to you” is a fair reply when you don't have the answer.",
          assumptions: ["The team member may ask when they'll hear back. The manager should decide what to say."],
        },
        unsure: {
          replies: {
            direct_professional: "Yes. <<Today, thank them for asking and say you're looking into it, without saying yes or no.>> {{What are you least sure about: the process, or whether the team can cover it?}} I can send you the request form today, or do a 20-minute call tomorrow.",
            warm_conversational: "Of course. <<For today, thank them for raising it and say you're looking into it. No need for a yes or no yet.>> {{What's worrying you most, the process or covering those days?}} I can send you the request form today, or we can have a 20-minute call tomorrow.",
            formal_precise: "Yes. <<I suggest that you acknowledge the request today without indicating a decision.>> {{Could you tell me whether your main concern is the process or team cover?}} I can send you the standard form today, or arrange a 20-minute call tomorrow.",
          },
          aiContribution: "The manager can reply today with one safe line while you find out where they need help.",
          humanDecision: "You weren't sure what the manager needed, so the reply covers today and asks one question.",
          additionWhy: "The answer tells you whether to send the form or book the call.",
          alternativeNote: "If the manager has handled one of these before, just send the form.",
          lesson: "Cover the urgent part first. Then ask about the rest.",
          assumptions: ["You don't know what the manager is unsure about."],
        },
      },
    },
  },
];
