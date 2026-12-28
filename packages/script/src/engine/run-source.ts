import { SCRIPT_LIMITS } from '../limits/script-limits.js';

import {
    closeSession,
    conclude,
    drainJobs,
    newSession,
    start,
    type RunOptions,
    type RunResult,
    type Session,
} from './session.js';
import { newLoop, step } from './script-loop.js';
import type { WasmModule } from './wasm-module.js';

/** What a thrown cause that is none of the script's comes to: a trap of the instance. */
function trapped(cause: unknown): RunResult {
    return {
        ok: false,
        error: { message: String(cause), errorName: 'EngineTrap' },
        fault: 'trap',
    };
}

/**
 * Lets the script go on while it waits: for main to answer a send, or for a timer of its own to
 * come due, and runs the jobs that follow each. The wait for a send is not time of the script;
 * that for a timer is.
 */
async function pump(
    session: Session,
    handle: Parameters<typeof conclude>[1],
): Promise<RunResult | undefined> {
    const early = drainJobs(session);

    if (early !== undefined) {
        return early;
    }

    const loop = newLoop(session, handle);
    let ended: RunResult | undefined;

    while (ended === undefined && !session.clock.exceeded && (await step(loop))) {
        ended = drainJobs(session);
    }

    return ended;
}

async function evaluate(session: Session, source: string): Promise<RunResult> {
    const started = start(session, source);

    if ('failed' in started) {
        return started.failed;
    }

    try {
        return conclude(session, started.handle, await pump(session, started.handle));
    } finally {
        started.handle.dispose();
    }
}

/**
 * Closes the session of a run that has its result. A close that fails takes nothing back from
 * what the run read: only the instance is not fit to go on.
 */
function closed(session: Session, result: RunResult): RunResult {
    try {
        closeSession(session);

        return result;
    } catch {
        return { fault: 'trap', ...result };
    }
}

/**
 * Runs one script on a runtime and a context of its own, over the WASM instance, and hands back
 * the string it ends on (or the one a promise it ends on is fulfilled with) or the error it threw.
 * `options.lines` places an error in the script and not in what wraps it. With `options.link` the
 * guest may ask main, and the run waits for the answers; without it the guest has no way out.
 * Nothing of the script survives the call, answered or not.
 *
 * A script that uses up its time or memory, or a WASM that traps, comes back with a `fault`: the
 * instance is not to be used again. A value can come with one too, when only the close failed.
 */
export async function runSource(
    wasm: WasmModule,
    source: string,
    runMs: number = SCRIPT_LIMITS.runMs,
    options: RunOptions = {},
): Promise<RunResult> {
    try {
        const session = newSession(wasm, runMs, options);

        return closed(session, await evaluate(session, source));
    } catch (cause) {
        return trapped(cause);
    }
}
