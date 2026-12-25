import type { DecisionId, ErrorCode, RoleId, RoundNumber, SafeError, ToneId } from './core';
import {
  composeFallbackReply, getCuratedRound, getFixture, replyResponseSchema, roundResponseSchema, safeErrorSchema, validateReply, validateRound,
} from './core';
import type { ReplyResult, RoundResult } from './state-machine';

export interface RoundInput {
  exerciseId: string;
  roleId: RoleId;
  roundNumber: RoundNumber;
  previousRoundToken: string | null;
  requestId: string;
}
export interface ReplyInput {
  exerciseId: string;
  round: RoundResult;
  decisionId: DecisionId;
  toneId: ToneId;
  preferProse: boolean;
  requestId: string;
}
export interface ReplyTestService {
  getRound(input: RoundInput, signal: AbortSignal): Promise<RoundResult>;
  getReply(input: ReplyInput, signal: AbortSignal): Promise<ReplyResult>;
}

export class ServiceError extends Error {
  constructor(readonly code: ErrorCode, message: string) {
    super(message);
    this.name = 'ServiceError';
  }
}

export function curatedRound({ roleId, roundNumber }: Pick<RoundInput, 'roleId' | 'roundNumber'>): RoundResult {
  return { mode: 'curated', round: getCuratedRound(roleId, roundNumber), roundToken: null };
}

/** Works on curated and live rounds alike: the scenario on screen never changes. */
export function curatedReply({ round, decisionId, toneId, preferProse }: Pick<ReplyInput, 'round' | 'decisionId' | 'toneId' | 'preferProse'>): ReplyResult {
  return { mode: 'curated', content: composeFallbackReply(round.round, { decisionId, toneId, preferProse }), decisionId, toneId, preferProse };
}

export const curatedService: ReplyTestService = {
  getRound: async (input) => curatedRound(input),
  getReply: async (input) => curatedReply(input),
};

const OFFLINE = 'We couldn’t reach the live service. Your choices are saved.';
const GENERIC: Record<ErrorCode, string> = {
  INVALID_INPUT: 'Something in that request didn’t look right. Your choices are saved.',
  EXPIRED_ROUND: 'This live example has expired. Your choices are saved.',
  RATE_LIMITED: 'Live examples are busy right now. Your choices are saved.',
  TEMPORARY_UNAVAILABLE: 'Live examples aren’t available right now. Your choices are saved.',
  INTERNAL_ERROR: 'Something went wrong on our side. Your choices are saved.',
};
const codeForStatus = (status: number): ErrorCode =>
  status === 410 ? 'EXPIRED_ROUND' : status === 429 ? 'RATE_LIMITED' : status === 502 || status === 503 || status === 504 ? 'TEMPORARY_UNAVAILABLE' : status < 500 ? 'INVALID_INPUT' : 'INTERNAL_ERROR';

export interface LiveServiceOptions {
  baseUrl: string;
  publishableKey: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export function createLiveService({ baseUrl, publishableKey, timeoutMs = 35_000, ...rest }: LiveServiceOptions): ReplyTestService {
  const doFetch: typeof fetch = rest.fetch ?? ((input, init) => fetch(input, init));

  async function post(path: 'round' | 'reply', body: unknown, signal: AbortSignal): Promise<unknown> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal.aborted) abort();
    signal.addEventListener('abort', abort);
    const timer = setTimeout(abort, timeoutMs);
    try {
      const response = await doFetch(`${baseUrl}/functions/v1/reply-test/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: publishableKey },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const data: unknown = await response.json().catch(() => null);
      if (response.ok) return data;
      const safe = safeErrorSchema.safeParse(data);
      const code = safe.success ? (safe.data as SafeError).code : codeForStatus(response.status);
      throw new ServiceError(code, GENERIC[code]);
    } catch (error) {
      if (error instanceof ServiceError) throw error;
      throw new ServiceError('TEMPORARY_UNAVAILABLE', OFFLINE);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
  }
  const badResponse = () => new ServiceError('INTERNAL_ERROR', GENERIC.INTERNAL_ERROR);

  return {
    async getRound(input, signal) {
      // A transfer round needs a signed first round. Without one, stay curated.
      if (input.roundNumber === 2 && !input.previousRoundToken) return curatedRound(input);
      const data = await post('round', {
        exerciseId: input.exerciseId, roleId: input.roleId, roundNumber: input.roundNumber, requestId: input.requestId,
        ...(input.roundNumber === 2 ? { previousRoundToken: input.previousRoundToken } : {}),
      }, signal);
      const parsed = roundResponseSchema.safeParse(data);
      if (!parsed.success) throw badResponse();
      const checked = validateRound(parsed.data.round, getFixture(input.roleId, input.roundNumber));
      if (checked.ok === false) throw badResponse();
      return { mode: parsed.data.mode, round: checked.value, roundToken: parsed.data.roundToken };
    },
    async getReply(input, signal) {
      if (!input.round.roundToken) return curatedReply(input);
      const { decisionId, toneId, preferProse } = input;
      const data = await post('reply', { exerciseId: input.exerciseId, roundToken: input.round.roundToken, decisionId, toneId, preferProse, requestId: input.requestId }, signal);
      const parsed = replyResponseSchema.safeParse(data);
      if (!parsed.success) throw badResponse();
      const { roleId, roundNumber } = input.round.round.scenario;
      const checked = validateReply(parsed.data.reply, input.round.round, getFixture(roleId, roundNumber), decisionId);
      if (checked.ok === false) throw badResponse();
      return { mode: parsed.data.mode, content: checked.value, decisionId, toneId, preferProse };
    },
  };
}
