import type { ScenarioFixture } from "./types.ts";
import { BY_TEN, PENDING } from "./types.ts";

export const engineeringItFixtures: ScenarioFixture[] = [
  {
    templateId: "engineering-update-v1",
    templateVersion: 1,
    roleId: "engineering_it",
    scenarioType: "manager_update",
    roundNumber: 1,
    recipient: "Your engineering manager",
    title: "“Are we good to go with the release?”",
    incoming: "Are we good to go with the release? I need to tell the other teams something today.",
    recipientNeed: "A status that other teams can rely on.",
    facts: [
      { id: "f1", kind: "known", text: "The release is tested and the draft release notes are ready." },
      { id: "f2", kind: "unknown", text: "Sign-off is outstanding, and nobody has said when it will come." },
      { id: "f3", kind: "known", text: "Nobody is authorised to deploy without sign-off." },
      { id: "f4", kind: "permitted_action", text: "You can send the draft release notes for review today." },
      { id: "f5", kind: "permitted_action", text: "You can give a status update by 10 AM tomorrow." },
    ],
    decisionQuestion: "Should other teams see the notes before sign-off?",
    options: {
      a: {
        label: "Send the draft notes today",
        tradeoff: "Teams can prepare, but may assume the release is approved.",
        strategy: "Offer the draft release notes for review today. Say sign-off is outstanding and nothing will be deployed without it. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4", "f5"],
        must: ["sign-off", "notes", "today", PENDING, BY_TEN],
      },
      b: {
        label: "Hold until sign-off",
        tradeoff: "No mixed messages, but teams get less time to prepare.",
        strategy: "Say the release is tested but not approved. Hold the notes until sign-off. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f5"],
        must: ["sign-off", "hold|wait|until|once", PENDING, BY_TEN],
        mustNot: ["(?:send|share) [^.]*notes[^.]*today"],
      },
      unsure: {
        tradeoff: "Your manager knows what the other teams need today.",
        strategy: "Say the release is tested and sign-off is outstanding. Ask whether draft notes would help the other teams. Give a status update by 10 AM tomorrow.",
        allowedFactIds: ["f1", "f2", "f3", "f4", "f5"],
        must: ["sign-off", "notes", "\\?|\\bif\\b", BY_TEN],
      },
    },
    judgmentCall: "Whether draft notes would help other teams or mislead them",
    curated: {
      baseline: `Hey!

Absolutely, we are good to go! 🚀

This release is a game-changer. It's robust, it's scalable, and it's ready. The team delved deep into testing — edge cases, regressions, everything — and the results were stellar — truly stellar — across the board.

We'll deploy tomorrow morning, pending a quick formality.

This isn't merely a release. It's a pivotal leap forward for the entire organisation, and I couldn't be prouder of what we've achieved!`,
      audit: [
        { tag: "contradiction", quote: "Absolutely, we are good to go!", explanation: "It says “good to go”, then “pending a quick formality”. Sign-off is outstanding, so the real answer is no.", factIds: ["f2", "f3"] },
        { tag: "overpromise", quote: "We'll deploy tomorrow morning, pending a quick formality.", explanation: "Nobody is authorised to deploy, and sign-off has no date. It isn't a formality.", factIds: ["f2", "f3"] },
        { tag: "unsupported_claim", quote: "the results were stellar — truly stellar — across the board", explanation: "The facts say the release is tested. They don't say this.", factIds: ["f1"] },
        { tag: "em_dash_overuse", quote: "— edge cases, regressions, everything —", explanation: "Dash after dash makes a simple status hard to follow.", factIds: [] },
        { tag: "forced_structure", quote: "It's robust, it's scalable, and it's ready.", explanation: "A set of three where the third claim is wrong.", factIds: [] },
        { tag: "antithesis", quote: "This isn't merely a release. It's a pivotal leap forward for the entire organisation", explanation: "Your manager needs a status to pass on, not an announcement.", factIds: [] },
      ],
      aiInsight: "Other teams mostly need time to prepare. Draft release notes could give them that today, as long as they say sign-off is outstanding.",
      commitmentEdit: { before: "We'll deploy tomorrow morning, pending a quick formality.", tag: "overpromise", why: "Deployment depends on someone else's sign-off. Your update at 10 depends only on you." },
      removals: [
        { before: "Absolutely, we are good to go!", tag: "contradiction", why: "The reply now opens with the real status, so nobody plans around a wrong “yes”." },
        { before: "It's a pivotal leap forward for the entire organisation", tag: "antithesis", why: "Your manager needs a status they can pass on. The first two sentences now give them one." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "Not yet. The release is tested, but sign-off is still outstanding and we won't deploy without it. {{I can send you the draft release notes for review today so other teams can prepare.}} <<I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, nearly. Testing is done, but we're still waiting for sign-off, and we won't deploy without it. {{I can send you the draft release notes today so the other teams have something to prepare from.}} <<I'll let you know where sign-off stands by 10 AM tomorrow.>>",
            formal_precise: "The release is not yet approved. Testing is complete; sign-off is outstanding, and no deployment will take place without it. {{I can send the draft release notes for review today so that other teams can prepare.}} <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Other teams can use the draft notes to prepare now, even though the release isn't approved.",
          humanDecision: "You chose to share the draft notes before sign-off, with the status stated clearly.",
          additionWhy: "It gives your manager something to tell the other teams today.",
          alternativeNote: "If another team might treat the notes as a green light, hold them until sign-off.",
          lesson: "Tested, approved and deployed are three different states. Say which one you're in.",
        },
        b: {
          replies: {
            direct_professional: "Not yet. {{The release is tested, but sign-off is still outstanding and we won't deploy without it.}} I'd hold the release notes until then so nobody takes them as a green light. <<I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, not yet, I'm afraid. {{Testing is done, but we're still waiting for sign-off, and we won't deploy without it.}} I'd like to wait on the release notes so nobody thinks it's going ahead. <<I'll let you know where sign-off stands by 10 AM tomorrow.>>",
            formal_precise: "The release is not yet approved. {{Testing is complete, but sign-off is outstanding and no deployment will take place without it.}} I recommend holding the release notes until sign-off to avoid confusion. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "“Tested, not approved” is a status your manager can pass to other teams word for word.",
          humanDecision: "You chose to hold the notes until sign-off to avoid mixed messages.",
          additionTag: "critical_fact_omitted",
          additionWhy: "The first draft called sign-off a formality. This says nothing ships without it.",
          alternativeNote: "If teams need lead time, sharing draft notes marked “not approved” gives them a head start.",
          lesson: "A clear “not yet” with a reason is safer to pass on than a hopeful “yes”.",
        },
        unsure: {
          replies: {
            direct_professional: "Not yet. The release is tested, but sign-off is outstanding and we won't deploy without it. {{Would draft release notes help the other teams prepare, or should we wait?}} I can send them for review today. <<Either way, I'll update you by 10 AM tomorrow.>>",
            warm_conversational: "Hi, not yet. Testing is done, but we're waiting for sign-off, and we won't deploy without it. {{Do you think draft release notes would help the other teams today, or confuse them?}} If they'd help, I can send you the notes today. <<I'll update you by 10 AM tomorrow either way.>>",
            formal_precise: "The release is tested but not yet approved. Sign-off is outstanding, and no deployment will take place without it. {{Would it be useful for other teams to have the draft release notes today?}} If so, I can send them for review. <<I will provide a status update by 10 AM tomorrow.>>",
          },
          aiContribution: "Your manager talks to those teams and can judge whether draft notes would help or confuse them.",
          humanDecision: "You weren't sure how other teams would read the notes, so the reply gives the status and asks.",
          additionWhy: "It hands the judgment to the person who knows those teams.",
          alternativeNote: "If you've shared draft notes before without trouble, send them today and mark them as drafts.",
          lesson: "State the status first. Then ask about the part you can't judge.",
          assumptions: ["You don't know whether other teams would mistake draft notes for approval."],
        },
      },
    },
  },
  {
    templateId: "engineering-handoff-v1",
    templateVersion: 1,
    roleId: "engineering_it",
    scenarioType: "cross_team_handoff",
    roundNumber: 2,
    recipient: "The support team lead",
    title: "“What should we tell people?”",
    incoming: "People are asking us about the new login page that goes live on Monday. What should we tell them?",
    recipientNeed: "Answers support can give without checking with you each time.",
    facts: [
      { id: "f1", kind: "known", text: "The password reset steps change with the new page." },
      { id: "f2", kind: "unknown", text: "Some older phones show a blank page. The cause isn't known." },
      { id: "f3", kind: "permitted_action", text: "You can send support a one-page guide today." },
      { id: "f4", kind: "permitted_action", text: "Your team can take the older-phone cases directly." },
      { id: "f5", kind: "permitted_action", text: "You can join support's check-in on Monday morning." },
    ],
    decisionQuestion: "Who should handle the older-phone cases?",
    options: {
      a: {
        label: "Support handles everything",
        tradeoff: "One place for people to ask, but support can't fix a blank page.",
        strategy: "Send a one-page guide today that lists the older-phone problem as a known issue. Support answers all questions. Join the Monday check-in.",
        allowedFactIds: ["f1", "f2", "f3", "f5"],
        must: ["guide", "today", "password", "older phones?", "Monday"],
        mustNot: ["(?:send|pass|route|forward) (?:those|them|these|any)[^.]*(?:to us|to my team|to our team|straight)"],
      },
      b: {
        label: "Your team takes those cases",
        tradeoff: "Faster answers for those people, but more interruptions for you.",
        strategy: "Send a one-page guide today for general questions. Ask support to pass older-phone cases to your team while the cause is unknown.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["guide", "today", "password", "older phones?|older-phone", "to us|my team|our team|to me"],
        mustNot: ["check-in"],
      },
      unsure: {
        tradeoff: "Support knows how many cases it can carry.",
        strategy: "Send the guide today, say the older-phone cause is unknown, and ask whether support wants to keep those cases or pass them to your team.",
        allowedFactIds: ["f1", "f2", "f3", "f4"],
        must: ["guide", "today", "older phones?|older-phone", "\\?"],
      },
    },
    judgmentCall: "Which team should carry a problem nobody can explain yet",
    curated: {
      baseline: `Hi team,

What a great question! I love how customer-focused you always are.

The new login page isn't just a redesign, it's a reimagined experience. You can confidently tell everyone that it works perfectly on every device, with no action needed on their part.

- **Seamless:** Users will love it.
- **Secure:** Built with safety in mind.
- **Simple:** It speaks for itself.

Together, we're building a brighter future for our users, one login at a time!`,
      audit: [
        { tag: "unsupported_claim", quote: "it works perfectly on every device", explanation: "Some older phones show a blank page. Support would be telling people something that's wrong.", factIds: ["f2"] },
        { tag: "unsupported_claim", quote: "with no action needed on their part", explanation: "The password reset steps are changing, so people do need to know something.", factIds: ["f1"] },
        { tag: "missing_recipient_need", quote: null, explanation: "Support asked what to tell people. There's nothing here they could use as an answer.", factIds: ["f1", "f3"] },
        { tag: "forced_structure", quote: "- **Seamless:** Users will love it.", explanation: "A list would help support here, but these bullets are slogans.", factIds: [] },
        { tag: "glazing", quote: "I love how customer-focused you always are.", explanation: "Support has a queue of questions. The praise doesn't answer any.", factIds: [] },
        { tag: "grand_conclusion", quote: "Together, we're building a brighter future for our users, one login at a time!", explanation: "It's a login page. The ending takes the place of a next step.", factIds: [] },
      ],
      aiInsight: "Support will get older-phone questions either way. Telling them now that the cause is unknown lets them say “we know about it” instead of being surprised on Monday.",
      commitmentEdit: { before: "it works perfectly on every device", tag: "unsupported_claim", why: "Support can now give an honest answer to anyone who sees a blank page." },
      removals: [
        { before: "- **Seamless:** Users will love it.", tag: "forced_structure", why: "If you use a list, each line should be something support can say." },
        { before: "I love how customer-focused you always are.", tag: "glazing", why: "The answer to their question comes first now." },
      ],
      branches: {
        a: {
          replies: {
            direct_professional: "You can tell them this. [[The password reset steps will change on Monday.|<<Some older phones show a blank page, and we don't know why yet.>>]] {{I can send you a one-page guide today with the new steps and that known issue.}} I'll also join your Monday morning check-in to answer questions.",
            warm_conversational: "Good timing, here's what to tell people. [[The password reset steps will change on Monday.|<<Some older phones show a blank page, and we haven't found out why yet.>>]] {{I can send you a one-page guide today that covers both, so nobody has to improvise.}} I'll come to your Monday morning check-in too, in case anything else comes up.",
            formal_precise: "Please share the following. [[The password reset steps will change on Monday.|<<Some older phones display a blank page; the cause is not yet known.>>]] {{I can send you a one-page guide today covering the new steps and this known issue.}} I will also join your check-in on Monday morning to answer questions.",
          },
          aiContribution: "Listing the blank page as a known issue lets support answer it calmly instead of discovering it on Monday.",
          humanDecision: "You chose to keep all questions with support and back them up with a guide.",
          additionWhy: "Support gets something they can use without asking you each time.",
          alternativeNote: "If many people have older phones, taking those cases yourself may keep support's queue moving.",
          lesson: "A good handover gives people words they can use, including for the part you haven't solved.",
        },
        b: {
          replies: {
            direct_professional: "You can tell them this. [[The password reset steps will change on Monday.|<<Some older phones show a blank page, and we don't know why yet.>>]] {{I can send you a one-page guide today for the general questions.}} Please pass any older-phone cases to my team, so you don't have to troubleshoot them.",
            warm_conversational: "Good timing, here's what to tell people. [[The password reset steps will change on Monday.|<<Some older phones show a blank page, and we haven't found out why yet.>>]] {{I can send you a one-page guide today for everything general.}} Send anyone with an older phone to us. You shouldn't have to deal with something we haven't solved.",
            formal_precise: "Please share the following. [[The password reset steps will change on Monday.|<<Some older phones display a blank page; the cause is not yet known.>>]] {{I can send you a one-page guide today for general questions.}} Please refer all older-phone cases to my team while we investigate.",
          },
          aiContribution: "Splitting the cases keeps the unsolved problem with the team that can investigate it.",
          humanDecision: "You chose to have your own team take the older-phone cases.",
          additionWhy: "The guide covers the routine questions, so only the hard ones reach you.",
          alternativeNote: "If your team can't handle the interruptions, let support keep the cases and use a known-issue note.",
          lesson: "Hand over what's ready. Keep what's still broken with the people who can fix it.",
          assumptions: ["You don't know how many older-phone cases there will be."],
        },
        unsure: {
          replies: {
            direct_professional: "You can tell them this. [[The password reset steps will change on Monday.|<<Some older phones show a blank page, and we don't know why yet.>>]] I can send you a one-page guide today. {{Do you want to keep the older-phone cases, or pass them to my team?}} We can take them.",
            warm_conversational: "Good timing, here's what to tell people. [[The password reset steps will change on Monday.|<<Some older phones show a blank page, and we haven't found out why yet.>>]] I can send you a one-page guide today that covers both. {{Would you rather keep the older-phone cases, or send them to us?}} We're happy to take them.",
            formal_precise: "Please share the following. [[The password reset steps will change on Monday.|<<Some older phones display a blank page; the cause is not yet known.>>]] I can send you a one-page guide today. {{Would you prefer to handle the older-phone cases, or refer them to my team?}} We are able to take them.",
          },
          aiContribution: "Support gets the guide now, and the one open question goes to the person who knows the queue.",
          humanDecision: "You weren't sure how much support could carry, so the reply asks and offers to take the cases.",
          additionWhy: "It settles who owns the unsolved cases before Monday.",
          alternativeNote: "If you can't get an answer before Monday, take the cases yourself so nobody is left stuck.",
          lesson: "Before a handover, agree who owns the part that isn't solved.",
          assumptions: ["You don't know how many cases support can take on."],
        },
      },
    },
  },
];
