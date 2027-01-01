// The link at the bottom of every challenge email. See docs/challenge/README.md
import { readEnv } from '../server/challenge/env.js';
import { getUnsubscribe, postUnsubscribe } from '../server/challenge/unsubscribe.js';

export const GET = (request: Request) => getUnsubscribe(request);
export const POST = (request: Request) => postUnsubscribe(request, readEnv());
