import { parseStartDate } from './start-date';

export interface Challenge { id: string; number: number; title: string; path: string; question: string }

/**
 * The challenges people can do now, oldest first. To add one: put it here, add a row with the
 * same id to challenge_catalogue, and show <ChallengeFeedback> and <JoinChallenge> at its end.
 */
export const CHALLENGES = [
  { id: 'reply-test', number: 1, title: 'The Reply Test', path: '/reply-test', question: 'Have you tried this on a real work email?' },
] as const satisfies readonly Challenge[];

/** VITE_CHALLENGE_START_DATE in .env, as YYYY-MM-DD. Until it is set, no date or day is shown. */
export const START_DATE = parseStartDate(import.meta.env.VITE_CHALLENGE_START_DATE);
