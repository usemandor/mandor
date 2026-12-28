import { beforeAll, describe, expect, it } from 'vitest';

import { HOST_TIMERS, timerQueueOf } from '../../src/engine/timer-queue.js';
import { newWasmModule, type WasmModule } from '../../src/engine/wasm-module.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

describe('timerQueueOf', () => {
    /** The clock of the run may stop the guest in the middle of any call, this one too. */
    it('reads a queue that cannot answer as one with no timer waiting', () => {
        const runtime = wasm.newRuntime();
        const context = runtime.newContext();
        const stopped = `({ waitFor() { throw new Error('stopped'); } })`;

        context.unwrapResult(context.evalCode(`globalThis.${HOST_TIMERS} = ${stopped};`)).dispose();

        expect(timerQueueOf(context)?.waitFor(0)).toBe(-1);

        context.dispose();
        runtime.dispose();
    });
});
