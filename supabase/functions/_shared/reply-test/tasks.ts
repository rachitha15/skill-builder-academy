// The two fictional emails, and a hand-written draft for every set of choices.
//
// Rules for every draft here. content.test.ts checks the facts, numbers and promises, but no
// test can prove that nothing was added, so read every draft you change against the facts:
// - It states all of its task's facts, with the same numbers, times and certainty.
// - It adds no fact, date, reason or promise.
// - "none" is the draft an AI tool might write with no instructions: correct, polite
//   and usable, but padded. It must never be made silly to win the comparison.
import type { Combination, Preference } from "./contract.ts";

export interface Task {
  id: "report" | "laptops";
  /** Who you are writing to, and why. */
  recipient: string;
  situation: string;
  goal: string;
  facts: string[];
  drafts: Record<Combination, string>;
}

export const REPORT: Task = {
  id: "report",
  recipient: "Maya, your manager",
  situation: "She presents the quarterly report tomorrow afternoon and asks how it’s going.",
  goal: "Tell Maya where the report stands.",
  facts: [
    "Three of the four sections are complete.",
    "The Finance numbers don’t match yet, so the conclusion can’t be confirmed.",
    "You can send an update by 10 AM tomorrow.",
  ],
  drafts: {
    none: `Hi Maya,

Thank you for checking in on the quarterly report! This isn’t just a progress update — it’s a chance to make sure we are fully aligned ahead of tomorrow’s presentation.

Three of the four sections are now complete, giving us a strong foundation. It is worth highlighting that the Finance numbers do not reconcile yet, so the conclusion cannot be confirmed at this stage. I will share a further update by 10 AM tomorrow.

Best regards,`,
    status: `Hi Maya,

The quarterly report is not finished yet. The Finance numbers do not reconcile, so the conclusion cannot be confirmed at this stage.

Three of the four sections are now complete, giving us a strong foundation for tomorrow’s presentation. I will share a further update by 10 AM tomorrow to make sure we are fully aligned.

Best regards,`,
    short: `Hi Maya,

Thank you for checking in. Three of the four report sections are complete. The Finance numbers do not reconcile yet, so the conclusion cannot be confirmed. I will share an update by 10 AM tomorrow.

Best regards,`,
    plain: `Hi Maya,

Thanks for checking in on the quarterly report. Here’s where we are before tomorrow’s presentation.

Three of the four sections are done. I can’t confirm the conclusion yet, because the Finance numbers don’t match.

I’ll send you another update by 10 AM tomorrow.

Thanks,`,
    formal: `Dear Maya,

Thank you for your message about the quarterly report.

Three of the four sections are complete. The Finance numbers do not reconcile yet, and I am therefore unable to confirm the conclusion.

I will send you a further update by 10 AM tomorrow, ahead of the presentation.

Kind regards,`,
    "status+short": `Hi Maya,

The report is not finished yet. Three of the four sections are complete, but the Finance numbers do not reconcile, so the conclusion cannot be confirmed. I will share an update by 10 AM tomorrow.

Best regards,`,
    "status+plain": `Hi Maya,

The quarterly report isn’t finished yet. The Finance numbers don’t match, so I can’t confirm the conclusion.

Three of the four sections are done. I’ll send you another update by 10 AM tomorrow, before you present.

Thanks,`,
    "status+formal": `Dear Maya,

The quarterly report is not yet complete. The Finance numbers do not reconcile, and I am therefore unable to confirm the conclusion.

Three of the four sections are complete. I will send you a further update by 10 AM tomorrow, ahead of the presentation.

Kind regards,`,
    "short+plain": `Hi Maya,

Three of the four report sections are done. The Finance numbers don’t match yet, so I can’t confirm the conclusion. I’ll update you by 10 AM tomorrow.

Thanks,`,
    "short+formal": `Dear Maya,

Three of the four report sections are complete. The Finance numbers do not reconcile yet, so I am unable to confirm the conclusion. I will update you by 10 AM tomorrow.

Kind regards,`,
    "plain+formal": `Dear Maya,

Thank you for asking about the quarterly report. Three of the four sections are complete.

The Finance numbers do not match yet, so I cannot confirm the conclusion. I will send you another update by 10 AM tomorrow, before the presentation.

Kind regards,`,
  },
};

export const LAPTOPS: Task = {
  id: "laptops",
  recipient: "Daniel, your laptop supplier",
  situation: "Today’s delivery came up short, and you need a date for the rest.",
  goal: "Get Daniel to tell you when the missing laptops will arrive.",
  facts: [
    "You ordered 20 laptops. 12 arrived today.",
    "Your new hires start on Monday.",
    "You need Daniel to tell you by 3 PM on Thursday when the other 8 will arrive.",
  ],
  drafts: {
    none: `Hi Daniel,

I hope this email finds you well! Thank you for today’s delivery.

This isn’t just about laptops — it’s about giving our new hires the best possible start on Monday. Of the 20 laptops we ordered, 12 have arrived, leaving 8 outstanding.

Could you kindly confirm by 3 PM on Thursday when the remaining units will arrive? Please do not hesitate to reach out with any questions.

Best regards,`,
    status: `Hi Daniel,

Only 12 of the 20 laptops we ordered arrived today, leaving 8 outstanding. Could you kindly confirm by 3 PM on Thursday when the remaining units will arrive?

Our new hires start on Monday, and we want to give them the best possible start. Please do not hesitate to reach out with any questions.

Best regards,`,
    short: `Hi Daniel,

Thank you for today’s delivery. Of the 20 laptops we ordered, 12 have arrived and 8 are outstanding. Our new hires start on Monday. Could you confirm by 3 PM on Thursday when the rest will arrive?

Best regards,`,
    plain: `Hi Daniel,

Thanks for today’s delivery. I’m writing because part of the order is missing.

We ordered 20 laptops and got 12, so we’re still waiting for 8. Our new hires start on Monday.

Can you tell me by 3 PM on Thursday when the other 8 will arrive?

Thanks,`,
    formal: `Dear Daniel,

Thank you for today’s delivery.

We ordered 20 laptops and have received 12, which leaves 8 outstanding. Our new hires start on Monday.

I would be grateful if you could confirm by 3 PM on Thursday when the remaining laptops will arrive.

Kind regards,`,
    "status+short": `Hi Daniel,

Only 12 of the 20 laptops we ordered arrived today. Could you confirm by 3 PM on Thursday when the other 8 will arrive? Our new hires start on Monday.

Best regards,`,
    "status+plain": `Hi Daniel,

We’re still missing 8 of the 20 laptops we ordered. The other 12 came today, thanks.

Our new hires start on Monday. Can you tell me by 3 PM on Thursday when the last 8 will arrive?

Thanks,`,
    "status+formal": `Dear Daniel,

We have received 12 of the 20 laptops we ordered, and 8 are outstanding. I would be grateful if you could confirm by 3 PM on Thursday when the remaining laptops will arrive.

Our new hires start on Monday. Thank you for today’s delivery.

Kind regards,`,
    "short+plain": `Hi Daniel,

Thanks for today’s delivery. We’ve got 12 of the 20 laptops. Can you tell me by 3 PM on Thursday when the other 8 will arrive? Our new hires start on Monday.

Thanks,`,
    "short+formal": `Dear Daniel,

Thank you for today’s delivery. We have received 12 of the 20 laptops. Could you please confirm by 3 PM on Thursday when the remaining 8 will arrive? Our new hires start on Monday.

Kind regards,`,
    "plain+formal": `Dear Daniel,

Thank you for today’s delivery. We ordered 20 laptops and received 12, so 8 are still missing.

Our new hires start on Monday. Could you please let me know by 3 PM on Thursday when the remaining 8 will arrive?

Kind regards,`,
  },
};

export const wordCount = (text: string): number => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** What each choice did to the second email, in one line. `drafts` are the two being compared. */
export function whatChanged(chosen: readonly Preference[], drafts: { without: string; with: string }): string[] {
  const lines: Record<Preference, string> = {
    status: "Opens with the missing laptops",
    short: `${wordCount(drafts.with)} words instead of ${wordCount(drafts.without)}`,
    plain: "No “I hope this email finds you well” or “reach out”",
    formal: "Formal greeting and sign-off, without the padding",
  };
  return chosen.map((p) => lines[p]);
}
