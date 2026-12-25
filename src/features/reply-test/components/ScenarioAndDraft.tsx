import type { RoundContent } from '../core';
import { SCENARIO_NAMES } from '../labels';
import { AuditCallouts, HighlightedDraft, INITIAL_CALLOUTS, orderAudit } from './AuditCallouts';
import { Facts } from './Facts';
import { Panel, ScreenHeading } from './ui';

export function ScenarioAndDraft({ round, expanded, onExpand }: { round: RoundContent; expanded: boolean; onExpand: () => void }) {
  const { scenario } = round;
  const shown = expanded ? orderAudit(round.audit) : orderAudit(round.audit).slice(0, INITIAL_CALLOUTS);
  return (
    <>
      <ScreenHeading eyebrow={`${SCENARIO_NAMES[scenario.scenarioType]} · fictional`}>{scenario.title}</ScreenHeading>
      <div className="space-y-6">
        <div>
          <p className="mb-2 text-sm text-muted-foreground">{scenario.recipient} writes:</p>
          <blockquote className="rounded-lg rounded-tl-none bg-muted p-4 text-lg leading-relaxed">{scenario.incoming}</blockquote>
        </div>
        <Panel aria-label="Facts in this example">
          <Facts facts={scenario.facts} />
        </Panel>
        <Panel aria-labelledby="draft-heading">
          <h2 id="draft-heading" className="text-lg font-bold">An AI-style first draft</h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">Illustrative AI-style draft (contains intentional weaknesses)</p>
          <HighlightedDraft baseline={round.baseline} items={shown} />
        </Panel>
        <AuditCallouts audit={round.audit} expanded={expanded} onExpand={onExpand} />
        <Panel aria-labelledby="insight-heading" className="border-primary/40 bg-primary/5">
          <h2 id="insight-heading" className="mb-1 font-bold">Something AI can add</h2>
          <p className="leading-relaxed text-foreground/90">{round.aiInsight}</p>
        </Panel>
      </div>
    </>
  );
}
