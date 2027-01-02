// What the node files of a worker owe each other on top of the hygiene: main as a new process
// finds it. Main keeps one session per process, in module state: the origin it works in and the
// secrets it has learned. The files of a worker share their modules, so a file that resolved a
// secret and never forgot it handed the next file a session that already hid a value it never
// saw, and a test that a session starts with nothing to hide failed in one order and passed in
// another. Each file starts with no origin open and nothing learned.
//
// What main was still writing when a file ends lands in that file too. A commit that waited for its
// calm is made on the way out, git refuses it once the folder of the test is gone, and it would wait
// for its next try inside the next file.
//
// The modules are reached by their path and not through a barrel: `@mandor/host/testing` loads
// the IPC contract and the variables, `@mandor/runner` the worker of scripts, and what a setup
// loads runs for every file, so every pure file it touches would count as covered without a test
// of its own.
import { afterAll } from 'vitest';

import { setActiveOrigin } from '../../packages/host/src/origin/active-origin.js';
import { writesSettled } from '../../packages/host/src/runtime/write-drain.js';
import { forgetSessionSecrets } from '../../packages/runner/src/secret/session-secrets.js';
import { ledger } from './timer-ledger.js';

const timers = ledger();

setActiveOrigin(null);
forgetSessionSecrets();

afterAll(async () => {
    do {
        await writesSettled();
    } while (timers.runLeftovers());
});
