/* Every game the engine runs (docs/PHASE10-PLAN.md). A new game = one more module here; the engine does not change. */

import quiz from './quiz.js';
import trial from './trial.js';

const ALL = [quiz, trial];
const BY = new Map(ALL.map(k => [k.kind, k]));

export const kindOf = kind => BY.get(kind) || null;

/* the kinds an admin may make: the test game stays out of production */
export const kindsFor = env => ALL.filter(k => k.kind !== 'trial' || env.ENVIRONMENT !== 'production');
