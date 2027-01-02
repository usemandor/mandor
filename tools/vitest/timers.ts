// What a test file leaves waiting in the code runs before the file ends, in that file: the rule and
// its reason are in `tools/workspace/code-timers.mjs`. The files of a worker share one global
// scope, so the clock is wrapped once per worker and every file empties the ledger on its way out.
import { afterAll } from 'vitest';

import { ledger } from './timer-ledger.js';

const timers = ledger();

afterAll(() => {
    timers.runLeftovers();
});
