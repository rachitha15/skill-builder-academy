import type { FactKind, RoleId, ScenarioType } from './core';

export const ROLE_LABELS: Record<RoleId, string> = {
  general: 'General office',
  operations: 'Operations',
  customer_support: 'Customer support',
  marketing_sales: 'Marketing / sales',
  finance: 'Finance',
  engineering_it: 'Engineering / IT',
  people_hr: 'People / HR',
};
export const SCENARIO_NAMES: Record<ScenarioType, string> = {
  manager_update: 'Manager update',
  customer_followup: 'Customer follow-up',
  cross_team_handoff: 'Team handover',
  request_for_help: 'Request for help',
};
export const FACT_GROUPS: { kind: FactKind; heading: string }[] = [
  { kind: 'known', heading: 'What you know' },
  { kind: 'unknown', heading: 'What you don’t know' },
  { kind: 'permitted_action', heading: 'What you can offer' },
];
