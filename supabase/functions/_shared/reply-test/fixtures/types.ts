import type { AuditTag, ChangeTag, DecisionId, Fact, RoleId, RoundNumber, ScenarioType, ToneId } from "../contract.ts";

/** Markup allowed inside a curated reply; see `renderReply` in curated.ts.
 *  {{...}} marks the useful addition, <<...>> marks the corrected commitment and
 *  [[one.|two.]] marks sentences that become a list when the learner allows lists. */
export type ReplyMarkup = string;

export interface CuratedBranch {
  replies: Record<ToneId, ReplyMarkup>;
  aiContribution: string;
  humanDecision: string;
  /** Explains the {{...}} excerpt. */
  additionWhy: string;
  additionTag?: ChangeTag;
  alternativeNote: string;
  lesson: string;
  assumptions?: string[];
}

export interface BranchRule {
  tradeoff: string;
  /** Canonical strategy. Built here, never by a model or a client. */
  strategy: string;
  allowedFactIds: string[];
  /** Case-insensitive patterns that a reply on this branch must / must not contain. */
  must: string[];
  mustNot?: string[];
}

export interface ScenarioTemplate {
  templateId: string;
  templateVersion: 1;
  roleId: RoleId;
  scenarioType: ScenarioType;
  roundNumber: RoundNumber;
  recipient: string;
  title: string;
  incoming: string;
  recipientNeed: string;
  facts: Fact[];
  decisionQuestion: string;
  options: { a: BranchRule & { label: string }; b: BranchRule & { label: string }; unsure: BranchRule };
  /** The call only the sender can make, used in the round-two check. */
  judgmentCall: string;
}

export interface ScenarioFixture extends ScenarioTemplate {
  curated: {
    baseline: string;
    audit: { tag: AuditTag; quote: string | null; explanation: string; factIds: string[] }[];
    aiInsight: string;
    /** Pairs with the <<...>> excerpt. */
    commitmentEdit: { before: string; tag: ChangeTag; why: string };
    removals: { before: string; tag: ChangeTag; why: string }[];
    branches: Record<DecisionId, CuratedBranch>;
  };
}

// Shared pattern fragments for branch rules.
export const PENDING =
  "pending|unconfirmed|(?:not|n't)(?: yet)?(?: been)? (?:yet )?(?:confirmed|verified|tested|approved|matched|known|clear|identified)|don't (?:yet )?know|do not (?:yet )?know|outstanding|awaiting|waiting (?:for|on)|to be confirmed|unmatched|unknown|unverified|untested|yet to be|need(?:s|ed)? (?:confirming|confirmation|checking|to be confirmed)|haven't (?:yet )?(?:found|tested|identified)|have not (?:yet )?(?:found|tested|identified)|still open|being confirmed|nobody (?:has|knows|can)|don't have an? [a-z ]*date";
// Times reach these patterns normalised to "10 AM" (see normaliseTimes in validation.ts).
const byTomorrow = (time: string) => `${time} tomorrow|tomorrow(?: morning| afternoon)?,? (?:by|before|at) ${time}`;
export const BY_TEN = byTomorrow("10 ?AM");
export const BY_FIVE = byTomorrow("5 ?PM");
