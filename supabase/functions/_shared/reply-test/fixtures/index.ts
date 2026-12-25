import type { RoleId, RoundNumber } from "../contract.ts";
import type { ScenarioFixture } from "./types.ts";
import { customerSupportFixtures } from "./customer-support.ts";
import { engineeringItFixtures } from "./engineering-it.ts";
import { financeFixtures } from "./finance.ts";
import { generalFixtures } from "./general.ts";
import { marketingSalesFixtures } from "./marketing-sales.ts";
import { operationsFixtures } from "./operations.ts";
import { peopleHrFixtures } from "./people-hr.ts";

export const FIXTURES: readonly ScenarioFixture[] = [
  ...generalFixtures,
  ...operationsFixtures,
  ...customerSupportFixtures,
  ...marketingSalesFixtures,
  ...financeFixtures,
  ...engineeringItFixtures,
  ...peopleHrFixtures,
];

export function getFixture(roleId: RoleId, roundNumber: RoundNumber): ScenarioFixture {
  const fixture = FIXTURES.find((f) => f.roleId === roleId && f.roundNumber === roundNumber);
  if (!fixture) throw new Error(`No Reply Test fixture for ${roleId} round ${roundNumber}`);
  return fixture;
}

export function getFixtureById(templateId: string): ScenarioFixture | undefined {
  return FIXTURES.find((f) => f.templateId === templateId);
}
