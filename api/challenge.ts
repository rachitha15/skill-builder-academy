// Public: the shared progress numbers, and everything a visitor can send. See docs/challenge/README.md
import { readEnv } from '../server/challenge/env.js';
import { getCounts, postAction } from '../server/challenge/public.js';

export const GET = () => getCounts(readEnv());
export const POST = (request: Request) => postAction(request, readEnv());
