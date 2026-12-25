import type { ScenarioFixture } from "./types.ts";
import { BY_TEN, PENDING } from "./types.ts";

export const generalFixtures: ScenarioFixture[] = [
  {
    templateId: "general-update-v1",
    templateVersion: 1,
    roleId: "general",
    scenarioType: "manager_update",
    roundNumber: 1,
    recipient: "Your manager",
    title: "“Can we close this today?”",
    incoming: "Can we close this today? I need to update the team.",
    recipientNeed: "Something accurate to tell the team today.",
    facts: [
      { id: "f1", kind: "known", text: "The draft is ready." },
      { id: "f2", kind: "unknown", text: "Two Finance figures aren't confirmed, and nobody has said when they will be." },
      { id: "f3", kind: "permitted_action", text: "You can send a review copy today, clearly marked as a draft." },
      { id: "f4", kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    decisionQuestion: "What would help your manager most today?",
    options: {
      a: {
        label: "Send a review copy today",
        tradeoff: "They can start reading now, but two figures may still change.",
        strategy: "Offer a marked review copy today with the two Finance figures shown as pending. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["today", "review", PENDING, BY_TEN],
      },
      b: {
        label: "Wait for the final figures",
        tradeoff: "They get one clean version, but nothing to read today.",
        strategy: "Hold the document until both figures are confirmed. Give a status update by 10 AM tomorrow, without promising the final version by then.",
        allowedFactIds: ["f1", "f2", "f4"],
        must: [PENDING, BY_TEN, "hold|wait|once|until"],
        mustNot: ["review copy", "(?:send|share) (?:it|the draft|you the draft)[^.]*today"],
      },
      unsure: {
        tradeoff: "Offers the review copy and lets your manager choose.",
        strategy: "Say what is ready and what is pending. Offer a review copy if it helps, or a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["\\bif\\b|\\bor\\b|would", PENDING, BY_TEN],
      },
    },
    judgmentCall: "Whether a draft with two open figures is useful to your manager",
    curated: {
      baseline: `Hi,

Thank you for asking such an insightful question. This isn't just about closing a task — it's about ensuring alignment, accuracy, and impact.

I've made pivotal progress on the draft, and I want to underscore three key points:
- **Progress:** The draft is ready.
- **Alignment:** I'm working to finalise the remaining financial inputs.
- **Delivery:** I'll ensure we deliver the final version tomorrow morning.

Ultimately, this is a testament to our commitment to excellence. Looking forward to driving this across the finish line!`,
      audit: [
        { tag: "overpromise", quote: "I'll ensure we deliver the final version tomorrow morning.", explanation: "Finance hasn't said when the figures will be confirmed. You control a status update, not the final version.", factIds: ["f2", "f4"] },
        { tag: "ambiguity", quote: "I'm working to finalise the remaining financial inputs.", explanation: "Your manager can't tell that two figures are unconfirmed, or that you're waiting on Finance.", factIds: ["f2"] },
        { tag: "glazing", quote: "such an insightful question", explanation: "It was a routine status question. Praise delays the answer.", factIds: [] },
        { tag: "antithesis", quote: "This isn't just about closing a task — it's about ensuring alignment, accuracy, and impact.", explanation: "Your manager asked about closing the task. This turns a yes-or-no question into a speech.", factIds: [] },
        { tag: "forced_structure", quote: "- **Progress:** The draft is ready.", explanation: "Bold labels and bullets split up one short update. Two sentences would do.", factIds: [] },
        { tag: "inflated_vocabulary", quote: "pivotal progress", explanation: "“The draft is ready” says more in fewer words.", factIds: [] },
        { tag: "grand_conclusion", quote: "Ultimately, this is a testament to our commitment to excellence. Looking forward to driving this across the finish line!", explanation: "Two closing lines and still no next step your manager can use.", factIds: [] },
      ],
      aiInsight: "A review copy could unblock your manager today, as long as it's clearly marked provisional. If they need final figures to forward, it's better to wait and give a reliable time for an update.",
      commitmentEdit: { before: "I'll ensure we deliver the final version tomorrow morning.", tag: "overpromise", why: "You can promise an update at 10. You can't promise when Finance will confirm the figures." },
      removals: [
        { before: "it's about ensuring alignment, accuracy, and impact.", tag: "antithesis", why: "Your manager needs the status. The reply now opens with it." },
        { before: "such an insightful question", tag: "glazing", why: "A routine question doesn't need praise before the answer." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "The draft is ready. {{I can send it today for review with two Finance figures marked pending.}} <<I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, not quite, but you'll have something to tell the team: the draft is ready. {{I can send you a review copy today, with the two figures we're still waiting on from Finance marked as pending.}} <<I'll let you know where those stand by 10 AM tomorrow.>>",
            formal_precise: "This cannot be closed today. The draft is complete, with the exception of two figures that Finance has not yet confirmed. {{I can send a review copy today with both figures clearly marked as pending.}} <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "A provisional copy lets your manager start reading today while the two figures are still open.",
          humanDecision: "You chose to share a marked review copy today instead of waiting for the final figures.",
          additionWhy: "Gives your manager something to use today and is honest about what may change.",
          alternativeNote: "If your manager needs final numbers to forward, hold the copy and give a time for an update instead.",
          lesson: "Mark a review draft as provisional. A status update is not a promised delivery.",
        },
        b: {
          replies: {
            direct_professional: "The draft is ready, but {{two Finance figures are still unconfirmed.}} I'll hold off on sharing the final version and <<update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, we're close, but I don't think we can close it today. {{The draft is ready, and two figures are still waiting on Finance.}} I'd like to hold it until they're confirmed so you only have to read it once. <<I'll let you know where things stand by 10 AM tomorrow.>>",
            formal_precise: "This cannot be closed today. The draft is ready; however, {{two figures have not yet been confirmed by Finance.}} I will hold the document until both are confirmed. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Naming the two open figures tells your manager exactly why this can't close today.",
          humanDecision: "You chose to wait for confirmed figures before sharing the document.",
          additionTag: "critical_fact_omitted",
          additionWhy: "The first draft hid the reason for the delay. Now the team can be told.",
          alternativeNote: "If your manager only needs to start reading, a review copy marked as provisional would save a day.",
          lesson: "When you hold something back, say what you're waiting for and when you'll next report.",
        },
        unsure: {
          replies: {
            direct_professional: "The draft is ready; two Finance figures are still pending. {{I can send a review copy today if that helps}}, or <<update you by 10 AM tomorrow>> on the final version.",
            warm_conversational: "Hi, not quite yet. The draft is ready, but we're still waiting on two figures from Finance. {{Would a review copy today be useful, with those two marked?}} If you'd rather wait for the final numbers, that's fine too. <<Either way, I'll update you by 10 AM tomorrow.>>",
            formal_precise: "This cannot be closed today. The draft is ready, but two Finance figures have not yet been confirmed. {{Would a review copy be useful today, with both figures marked as pending?}} In either case, <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Offering the review copy as an option finds out what your manager needs without slowing them down.",
          humanDecision: "You weren't sure what your manager needs, so the reply offers a choice and commits only to an update.",
          additionWhy: "It offers a review copy without guessing whether your manager wants one.",
          alternativeNote: "Once you know whether they want to read or to forward, pick one route and drop the question.",
          lesson: "When you don't know what someone needs, offer a clear choice and promise only what you control.",
          assumptions: ["You don't yet know whether your manager wants to read the draft or forward final figures."],
        },
      },
    },
  },
  {
    templateId: "general-help-v1",
    templateVersion: 1,
    roleId: "general",
    scenarioType: "request_for_help",
    roundNumber: 2,
    recipient: "A colleague in another team",
    title: "“Could you help me with the slides?”",
    incoming: "Could you help me with the client workshop slides? It's on Thursday and I'm behind.",
    recipientNeed: "To know what help is actually available, and when.",
    facts: [
      { id: "f1", kind: "known", text: "You ran this workshop before and still have your outline." },
      { id: "f2", kind: "known", text: "You have one free hour tomorrow morning and nothing else before Thursday." },
      { id: "f3", kind: "unknown", text: "You don't know which slides are finished." },
      { id: "f4", kind: "permitted_action", text: "You can share your old outline today." },
      { id: "f5", kind: "permitted_action", text: "You can use the hour tomorrow to review slides." },
    ],
    decisionQuestion: "Where is your limited time most useful?",
    options: {
      a: {
        label: "Share the outline today",
        tradeoff: "They can start right away, but they still build the slides alone.",
        strategy: "Offer the old outline today as a starting point. Be clear that you can't build slides before Thursday.",
        allowedFactIds: ["f1", "f2", "f4"],
        must: ["outline", "today", "can't|cannot|won't|will not|only|not able|unable|don't have (?:the |any )?time"],
        mustNot: ["review your slides|review the slides"],
      },
      b: {
        label: "Review slides tomorrow",
        tradeoff: "They get focused feedback, but only on what's ready by then.",
        strategy: "Offer the free hour tomorrow morning to review slides, and ask which ones matter most. Be clear that it's one hour.",
        allowedFactIds: ["f2", "f3", "f5"],
        must: ["tomorrow morning", "hour", "which"],
        mustNot: ["\\boutline\\b"],
      },
      unsure: {
        tradeoff: "Asks what's missing before you commit your only free hour.",
        strategy: "Ask which slides are done, and offer either the outline today or a one-hour review tomorrow morning.",
        allowedFactIds: ["f1", "f2", "f3", "f4", "f5"],
        must: ["outline", "hour", "\\?"],
      },
    },
    judgmentCall: "How much of your own time to offer",
    curated: {
      baseline: `Hi there!

Absolutely, I'd be thrilled to help! What a fantastic opportunity to collaborate — and honestly, teamwork like this is what makes work meaningful.

Don't worry about a thing. I'll make sure the slides are completely ready for Thursday. We can delve into the narrative, elevate the visuals, and create something truly memorable for the client.

Remember, a great workshop isn't just a set of slides — it's a journey we take the client on. Together, we've got this!`,
      audit: [
        { tag: "overpromise", quote: "I'll make sure the slides are completely ready for Thursday.", explanation: "You have one free hour. Your colleague may stop working on slides you can't finish.", factIds: ["f2"] },
        { tag: "missing_next_step", quote: null, explanation: "Nothing says what you'll do or when, so your colleague still can't plan around your help.", factIds: ["f4", "f5"] },
        { tag: "glazing", quote: "What a fantastic opportunity to collaborate", explanation: "They're behind and stressed. Enthusiasm isn't the help they asked for.", factIds: [] },
        { tag: "inflated_vocabulary", quote: "delve into the narrative, elevate the visuals", explanation: "It sounds like a plan but names no task.", factIds: [] },
        { tag: "antithesis", quote: "a great workshop isn't just a set of slides — it's a journey we take the client on.", explanation: "They asked for help with slides. This lectures them about workshops.", factIds: [] },
        { tag: "grand_conclusion", quote: "Together, we've got this!", explanation: "A cheer in place of a next step.", factIds: [] },
      ],
      aiInsight: "Your old outline could save them hours and costs you a few minutes. It may help more than an hour of your time, if they're stuck on structure and not on polish.",
      commitmentEdit: { before: "I'll make sure the slides are completely ready for Thursday.", tag: "overpromise", why: "You can't finish the slides for them. The reply now says exactly what you can give." },
      removals: [
        { before: "What a fantastic opportunity to collaborate", tag: "glazing", why: "Someone who is behind needs the offer first." },
        { before: "it's a journey we take the client on.", tag: "antithesis", why: "The line taught a lesson nobody asked for." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "Yes, I can help get you started. {{I ran this workshop before, and I can share my outline today for you to build from.}} <<I can't build slides with you before Thursday, so please treat the outline as my contribution.>>",
            warm_conversational: "Happy to help, and I know the feeling. {{I've run this workshop before and still have my outline, so I can share it today and you won't be starting from a blank page.}} <<I can't build slides with you before Thursday, but I hope it saves you some time.>>",
            formal_precise: "I can help with a starting point. {{I have an outline from a previous run of this workshop and can share it with you today.}} <<I will not be able to build slides before Thursday, so the outline is what I can offer.>>",
          },
          aiContribution: "Reusing an outline you already have gives real help today at almost no cost to you.",
          humanDecision: "You chose to share existing material and keep your free hour.",
          additionWhy: "Your colleague gets something they can use straight away.",
          alternativeNote: "If their structure is already settled, an hour of review tomorrow would help more than an outline.",
          lesson: "Say what you can give and where it stops. A small, definite offer beats a big, vague one.",
        },
        b: {
          replies: {
            direct_professional: "Yes. <<I have one free hour tomorrow morning and can use it to review slides.>> {{Which ones matter most, and are any ready to look at?}} I don't have more time before Thursday, so let's focus on those.",
            warm_conversational: "Of course. <<I've got one free hour tomorrow morning, and I'm happy to spend it going through slides with you.>> {{Which ones are worrying you most?}} That's all the time I have before Thursday, so let's make it count on the ones you pick.",
            formal_precise: "Yes, I can assist. <<I have one hour available tomorrow morning and can use it to review slides.>> {{Please let me know which slides are ready and which matter most.}} I have no further availability before Thursday.",
          },
          aiContribution: "Asking which slides matter most makes one hour go much further.",
          humanDecision: "You chose to spend your free hour tomorrow on a focused review.",
          additionTag: "missing_next_step",
          additionWhy: "You don't know which slides are done. The question gives your colleague a clear next step.",
          alternativeNote: "If they haven't started, your old outline would help them sooner than a review.",
          lesson: "Put a size on your help. One stated hour is easier to plan around than “happy to help”.",
          assumptions: ["You're assuming at least some slides will be ready to review tomorrow morning."],
        },
        unsure: {
          replies: {
            direct_professional: "I can help, within limits. {{Which slides are done, and where are you stuck?}} <<I can share my outline from last time today, or spend an hour tomorrow morning reviewing what you have.>> Tell me which is more useful.",
            warm_conversational: "Sure, let's work out what would help most. {{How far have you got, and what's holding you up?}} <<I can share my old outline today, or go through slides with you for an hour tomorrow morning.>> Just tell me which you'd prefer.",
            formal_precise: "I can offer some help. {{Could you tell me which slides are finished and where you need support?}} <<I can share an outline from a previous workshop today, or review slides for one hour tomorrow morning.>> Please let me know which would be more useful.",
          },
          aiContribution: "Two concrete offers are easier to answer than “how can I help?”",
          humanDecision: "You weren't sure what they needed, so the reply asks first and offers two things you can really do.",
          additionWhy: "You don't know what's finished, and the answer decides which offer is useful.",
          alternativeNote: "If time is very short, skip the question and share the outline now. It costs you almost nothing.",
          lesson: "Before you commit scarce time, ask one question that decides how to use it.",
          assumptions: ["You don't know how far along the slides are."],
        },
      },
    },
  },
];
