import { describe, expect, it } from 'vitest';

import { SCRIPT_LIMITS } from '../../src/limits/script-limits.js';
import { newWasmModule } from '../../src/engine/wasm-module.js';

describe('newWasmModule', () => {
    it('gives a module that makes a fresh runtime each time', async () => {
        const wasm = await newWasmModule();
        const first = wasm.newRuntime();
        const second = wasm.newRuntime();

        expect(first).not.toBe(second);

        first.dispose();
        second.dispose();
    });

    it('loads the variant and evaluates with it', async () => {
        const wasm = await newWasmModule();
        const runtime = wasm.newRuntime();
        const context = runtime.newContext();
        const handle = context.unwrapResult(context.evalCode('1 + 1'));

        expect(context.getNumber(handle)).toBe(2);

        handle.dispose();
        context.dispose();
        runtime.dispose();
    });

    // A memory that grows drops the views the library still reads through, and leaves a context
    // nobody lets go of: the close of the run then aborts.
    it('lives in a memory as big as the limit from the start, which never grows', async () => {
        const wasm = await newWasmModule();
        const memory = wasm.getWasmMemory();

        expect(memory.buffer.byteLength).toBe(SCRIPT_LIMITS.memoryBytes);
        expect(() => memory.grow(1)).toThrow(RangeError);
    });

    it('gives each module a memory of its own, so two instances never share bytes', async () => {
        const [first, second] = await Promise.all([newWasmModule(), newWasmModule()]);

        expect(first.getWasmMemory()).not.toBe(second.getWasmMemory());
    });
});
