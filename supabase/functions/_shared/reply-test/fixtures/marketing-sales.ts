import type { ScenarioFixture } from "./types.ts";
import { BY_TEN, PENDING } from "./types.ts";

export const marketingSalesFixtures: ScenarioFixture[] = [
  {
    templateId: "marketing-update-v1",
    templateVersion: 1,
    roleId: "marketing_sales",
    scenarioType: "manager_update",
    roundNumber: 1,
    recipient: "Your marketing manager",
    title: "“Is the campaign ready to sign off?”",
    incoming: "Is the campaign ready to sign off? I'd like to get it approved today.",
    recipientNeed: "To know what can be approved today and what can't.",
    facts: [
      { id: "f1", kind: "known", text: "The creative draft is finished." },
      { id: "f2", kind: "unknown", text: "Two budget values are waiting for confirmation, with no date given." },
      { id: "f3", kind: "permitted_action", text: "You can send the creative for review today, separate from the budget." },
      { id: "f4", kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    decisionQuestion: "Should the creative go ahead without the budget?",
    options: {
      a: {
        label: "Send the creative today",
        tradeoff: "Feedback starts now, but the budget needs its own sign-off later.",
        strategy: "Offer the creative for review today and keep the budget separate, with two values pending. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["creative", "today", "budget", PENDING, BY_TEN],
      },
      b: {
        label: "Present it all together",
        tradeoff: "One decision with the full picture, but nothing to approve today.",
        strategy: "Hold the campaign until both budget values are confirmed, so it can be approved once. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f4"],
        must: ["budget", PENDING, BY_TEN, "together|hold|wait|until|once|one (?:go|approval|decision)"],
        mustNot: ["(?:send|share) [^.]*today"],
      },
      unsure: {
        tradeoff: "Asks how your manager likes to approve things.",
        strategy: "Say the creative is finished and two budget values are pending. Ask whether to review the creative first. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["creative", "budget", PENDING, "\\?|\\bif\\b", BY_TEN],
      },
    },
    judgmentCall: "Whether creative and budget can be approved separately",
    curated: {
      baseline: `Hi!

What an exciting moment for the brand! I'm delighted to say the campaign is ready to go.

This campaign weaves a rich tapestry of storytelling, strategy, and style. It doesn't simply sell a product; it sparks a movement.

- **Creative:** Bold, fresh, and finished.
- **Budget:** On track and fully aligned.
- **Impact:** Set to exceed every expectation.

I can't wait to watch this pivotal campaign soar to new heights. Let's make some magic!`,
      audit: [
        { tag: "unsupported_claim", quote: "- **Budget:** On track and fully aligned.", explanation: "Two budget values are still waiting for confirmation. Your manager could approve spend that isn't settled.", factIds: ["f2"] },
        { tag: "unsupported_claim", quote: "the campaign is ready to go", explanation: "The creative is ready. The campaign isn't, because part of the budget is open.", factIds: ["f1", "f2"] },
        { tag: "overpromise", quote: "Set to exceed every expectation.", explanation: "Nothing has launched, so there's no result to point to.", factIds: ["f1"] },
        { tag: "antithesis", quote: "It doesn't simply sell a product; it sparks a movement.", explanation: "Your manager needs a sign-off decision. This is a tagline.", factIds: [] },
        { tag: "inflated_vocabulary", quote: "weaves a rich tapestry of storytelling, strategy, and style", explanation: "It describes nothing your manager could review.", factIds: [] },
        { tag: "grand_conclusion", quote: "soar to new heights. Let's make some magic!", explanation: "The message ends without saying what to approve.", factIds: [] },
      ],
      aiInsight: "Sign-off doesn't have to be all or nothing. Your manager could review the creative today while the two budget values are confirmed separately.",
      commitmentEdit: { before: "the campaign is ready to go", tag: "unsupported_claim", why: "Only the creative is ready. The reply says when you'll report on the rest." },
      removals: [
        { before: "It doesn't simply sell a product; it sparks a movement.", tag: "antithesis", why: "An approval request should say what needs approving." },
        { before: "weaves a rich tapestry of storytelling, strategy, and style", tag: "inflated_vocabulary", why: "“The creative draft is finished” is shorter and checkable." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "Not all of it. The creative draft is finished, but two budget values are still waiting for confirmation. {{I can send you the creative for review today and keep the budget separate.}} <<I'll update you on the budget by 10 AM tomorrow.>>",
            warm_conversational: "Hi, part of it is! The creative draft is finished, and we're waiting on two budget values. {{I can send you the creative today so you can get your feedback in while we sort out the numbers.}} <<I'll let you know where the budget stands by 10 AM tomorrow.>>",
            formal_precise: "The campaign is not yet ready for full approval. The creative draft is complete; two budget values are awaiting confirmation. {{I can send the creative for review today, separate from the budget.}} <<I will provide a status update on the budget by 10 AM tomorrow.>>",
          },
          aiContribution: "Splitting the sign-off lets the creative move today without anyone approving an unconfirmed budget.",
          humanDecision: "You chose to send the creative for review now and handle the budget separately.",
          additionWhy: "Your manager can make real progress today and won't approve open numbers by mistake.",
          alternativeNote: "If the budget could change the creative, it's better to present them together.",
          lesson: "When something is partly ready, split it: say what can be decided now and what can't.",
        },
        b: {
          replies: {
            direct_professional: "Not today. {{The creative draft is finished, but two budget values are still waiting for confirmation.}} I'd rather show you the creative and the budget together so you can approve the campaign once. <<I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, nearly, but not today. {{The creative draft is finished, and we're still waiting on two budget values.}} I'd like to bring you the whole thing together so you only have to approve it once. <<I'll let you know where we are by 10 AM tomorrow.>>",
            formal_precise: "The campaign is not yet ready for approval. {{The creative draft is complete, but two budget values are awaiting confirmation.}} I would prefer to present both together so that a single decision covers the campaign. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Explaining that one approval will cover everything gives your manager a reason to wait.",
          humanDecision: "You chose to present the creative and the budget together.",
          additionTag: "critical_fact_omitted",
          additionWhy: "The first draft called the budget aligned. This names what's open.",
          alternativeNote: "If your manager's time is the bottleneck, sending the creative today would use it better.",
          lesson: "If you're asking someone to wait, say what they gain from waiting.",
        },
        unsure: {
          replies: {
            direct_professional: "Not all of it. The creative draft is finished, but two budget values are still waiting for confirmation. {{Do you want to review the creative today, or see it all together?}} <<I'll update you on the budget by 10 AM tomorrow.>>",
            warm_conversational: "Hi, we're part of the way there. The creative draft is finished, and we're waiting on two budget values. {{Would you like to look at the creative today, or see everything in one go?}} Happy to do either. <<I'll update you on the budget by 10 AM tomorrow.>>",
            formal_precise: "The creative draft is complete; two budget values are awaiting confirmation. {{Would you prefer to review the creative today, or to consider the full campaign once the budget is confirmed?}} <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Some managers review in stages and some want the whole picture. Asking settles it.",
          humanDecision: "You weren't sure how your manager prefers to approve, so the reply asks.",
          additionWhy: "It turns “is it ready?” into a choice your manager can make now.",
          alternativeNote: "If you've worked with this manager before, you may already know the answer. Then just do it.",
          lesson: "Don't guess how someone wants to decide. Ask, and make both answers easy.",
          assumptions: ["You don't know whether your manager will review creative without a confirmed budget."],
        },
      },
    },
  },
  {
    templateId: "sales-followup-v1",
    templateVersion: 1,
    roleId: "marketing_sales",
    scenarioType: "customer_followup",
    roundNumber: 2,
    recipient: "A prospective client",
    title: "“Does it work with our booking system?”",
    incoming: "Thanks for the demo. Before I take this to my team, can you confirm it works with our booking system?",
    recipientNeed: "An answer they can repeat to their team without being caught out.",
    facts: [
      { id: "f1", kind: "known", text: "The product can export a standard calendar file." },
      { id: "f2", kind: "unknown", text: "Nobody has tested a direct connection to their booking system." },
      { id: "f3", kind: "permitted_action", text: "You can send the calendar export guide today." },
      { id: "f4", kind: "permitted_action", text: "You can set up a 30-minute test call with a product specialist this week." },
    ],
    decisionQuestion: "What should the client take to their team?",
    options: {
      a: {
        label: "What works today",
        tradeoff: "They can move now, but a file export may not be enough for them.",
        strategy: "Say the calendar export works and a direct connection hasn't been tested. Offer the export guide today.",
        allowedFactIds: ["f1", "f2", "f3"],
        must: ["export", "guide", "today", PENDING],
        mustNot: ["\\bcall\\b"],
      },
      b: {
        label: "A tested answer",
        tradeoff: "They get certainty, but the team conversation waits for a call.",
        strategy: "Say the calendar export works but a direct connection hasn't been tested. Offer a 30-minute test call this week with a product specialist before they go to their team.",
        allowedFactIds: ["f1", "f2", "f4"],
        must: ["test", "export", "30[- ]minute|30 minutes", "this week", PENDING],
        mustNot: ["\\bguide\\b"],
      },
      unsure: {
        tradeoff: "You find out what “works with” means to them.",
        strategy: "Say the export works and a direct connection hasn't been tested. Ask what they need the two systems to do. Offer the guide or a test call this week.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["\\?", "export", PENDING],
      },
    },
    judgmentCall: "How much certainty the client needs before their team meeting",
    curated: {
      baseline: `Hi,

Thank you so much for your brilliant question — it really shows how forward-thinking your team is!

I'm thrilled to confirm that our platform integrates seamlessly with all major booking systems, including yours. You'll be up and running in no time.

Choosing us isn't just a software decision, it's an investment in your team's future. In today's fast-paced world, that kind of holistic synergy is truly game-changing.

I look forward to embarking on this exciting journey together!`,
      audit: [
        { tag: "unsupported_claim", quote: "our platform integrates seamlessly with all major booking systems, including yours", explanation: "Nobody has tested their system. The client would repeat this to their team as fact.", factIds: ["f2"] },
        { tag: "overpromise", quote: "You'll be up and running in no time.", explanation: "You can't know that until the connection has been tested.", factIds: ["f2"] },
        { tag: "critical_fact_omitted", quote: null, explanation: "It leaves out the calendar export, which works today and might be all they need.", factIds: ["f1", "f3"] },
        { tag: "glazing", quote: "it really shows how forward-thinking your team is!", explanation: "It's a basic question any buyer would ask. Flattery can sound like dodging it.", factIds: [] },
        { tag: "inflated_vocabulary", quote: "that kind of holistic synergy is truly game-changing", explanation: "It says nothing about whether the two systems work together.", factIds: [] },
        { tag: "antithesis", quote: "Choosing us isn't just a software decision, it's an investment in your team's future.", explanation: "The client asked a technical question and got a pitch.", factIds: [] },
      ],
      aiInsight: "“Works with” can mean many things. If the client only needs bookings to show up in a calendar, the export you already have might be enough.",
      commitmentEdit: { before: "our platform integrates seamlessly with all major booking systems, including yours", tag: "unsupported_claim", why: "The client will repeat your answer to their team. Now it's one you can stand behind." },
      removals: [
        { before: "it really shows how forward-thinking your team is!", tag: "glazing", why: "A straight answer builds more trust than a compliment." },
        { before: "that kind of holistic synergy is truly game-changing", tag: "inflated_vocabulary", why: "The client can't take “synergy” to a meeting." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "I can't confirm that yet. The product exports a standard calendar file. Could you check whether your system can import one? <<We haven't tested a direct connection to your booking system.>> {{I can send you the export guide today so your team can see what works now.}}",
            warm_conversational: "Thanks for coming to the demo. I can't confirm that yet. You can export a standard calendar file today, but <<we haven't tested a direct connection to your booking system, so I don't want to promise that.>> {{I can send you the export guide today so your team can see what the export does.}}",
            formal_precise: "Thank you for attending the demo. The product supports export of a standard calendar file. <<A direct connection to your booking system has not been tested, so I cannot confirm it.>> {{I can send the export guide today so that your team can assess what is currently available.}}",
          },
          aiContribution: "The export guide gives the client something concrete for their team while the direct connection is untested.",
          humanDecision: "You chose to show what works today and be open about what hasn't been tested.",
          additionWhy: "The client leaves with something they can show their team.",
          alternativeNote: "If a file export clearly won't be enough, a test call first would save them an awkward meeting.",
          lesson: "Separate what works, what's untested and what you can send now. Buyers trust the difference.",
          assumptions: ["You don't know whether their booking system can import a calendar file."],
        },
        b: {
          replies: {
            direct_professional: "I can't confirm that yet. A standard calendar export works today, but <<we haven't tested a direct connection to your booking system.>> {{I can set up a 30-minute test call with a product specialist this week, before you take it to your team.}} Would that work for you?",
            warm_conversational: "Thanks for coming to the demo, and for checking this first. You can export a standard calendar file today, but <<we haven't tested a direct connection to your booking system, so I can't promise that yet.>> {{How about a 30-minute test call with one of our product specialists this week?}} Then you can go to your team with a real answer.",
            formal_precise: "Thank you for attending the demo. The product can export a standard calendar file. <<A direct connection to your booking system has not been tested, so I am unable to confirm it at this stage.>> {{I can arrange a 30-minute test call with a product specialist this week, before you present to your team.}} Please let me know if this would suit you.",
          },
          aiContribution: "A short test turns “I think so” into an answer the client can use.",
          humanDecision: "You chose to test the connection before the client goes to their team.",
          additionWhy: "It replaces a claim with a way to find out.",
          alternativeNote: "If their team meets before a call is possible, send the export guide so they have something to show.",
          lesson: "When you can't confirm something, offer the quickest way to find out.",
          assumptions: ["The test may show that a direct connection doesn't work."],
        },
        unsure: {
          replies: {
            direct_professional: "It depends what you need. We can export a standard calendar file today, but <<we haven't tested a direct connection to your booking system.>> {{What do you need the two systems to do?}} I can send the export guide or set up a test call this week, based on your answer.",
            warm_conversational: "Thanks for coming to the demo. We can export a standard calendar file today, though <<we haven't tested a direct connection to your booking system.>> {{Could you tell me what you'd want the two to do together?}} Then I can send you the export guide or set up a test call this week.",
            formal_precise: "Thank you for attending the demo. The product can export a standard calendar file; however, <<a direct connection to your booking system has not been tested.>> {{Could you describe what you need the two systems to do?}} I can then send the export guide or arrange a test call this week.",
          },
          aiContribution: "Asking what they need the systems to do may show that the export is already enough.",
          humanDecision: "You weren't sure what the client means by “works with”, so the reply asks before you claim anything.",
          additionWhy: "The answer tells you whether to send a guide or book a test.",
          alternativeNote: "If they mentioned their setup in the demo, use that and skip the question.",
          lesson: "When a request can mean several things, ask what they need it to do.",
          assumptions: ["You don't know what the client needs the two systems to do."],
        },
      },
    },
  },
];
