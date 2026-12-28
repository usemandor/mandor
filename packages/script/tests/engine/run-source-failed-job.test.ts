import { DisposableResult, type QuickJSContext } from 'quickjs-emscripten-core';
import { beforeAll, describe, expect, it } from 'vitest';

import { runSource } from '../../src/engine/run-source.js';
import { newWasmModule, type WasmModule } from '../../src/engine/wasm-module.js';

let engine: WasmModule;

beforeAll(async () => {
    engine = await newWasmModule();
});

/**
 * An engine whose jobs fail with `message`. What fails a job is the stop of the clock landing
 * between two of them, which real time brings about on some runs only: a throw of the script
 * inside a job rejects its promise and the job itself ends well.
 */
function failingJobs(message: string) {
    let context: QuickJSContext | undefined;

    const wasm: WasmModule = {
        newRuntime: (options) => {
            const runtime = engine.newRuntime(options);

            runtime.executePendingJobs = () => {
                if (context === undefined) {
                    throw new Error('the jobs of a run start after its context is made');
                }

                const error = Object.assign(context.newError(message), { context });

                return DisposableResult.fail(error, () => undefined);
            };

            return runtime;
        },
    };

    return {
        wasm,
        host: (made: QuickJSContext) => {
            context = made;
        },
    };
}

describe('runSource when a job of the engine fails', () => {
    it('ends on what failed, and waits for nothing else', async () => {
        const { wasm, host } = failingJobs('stopped between two jobs');
        const source = 'Promise.resolve().then(() => "done")';

        expect(await runSource(wasm, source, 1000, { hosts: [host] })).toMatchObject({
            ok: false,
            error: { message: 'stopped between two jobs' },
        });
    });
});
