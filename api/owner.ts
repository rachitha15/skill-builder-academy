// Private: the owner's dashboard and email export, behind a password. See docs/challenge/README.md
import { readEnv } from '../server/challenge/env.js';
import { getOwner, postOwner } from '../server/challenge/owner.js';

export const GET = (request: Request) => getOwner(request, readEnv());
export const POST = (request: Request) => postOwner(request, readEnv());
