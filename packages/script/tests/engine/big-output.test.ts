import { beforeAll, describe, expect, it } from 'vitest';

import { runScript } from '../../src/engine/run-script.js';
import { runSource } from '../../src/engine/run-source.js';
import { newWasmModule, type WasmModule } from '../../src/engine/wasm-module.js';
import { inputOf, outputOf } from './guest/support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/** A module whose runtimes throw on close, once they have closed. */
function failingClose(real: WasmModule): WasmModule {
    return {
        newRuntime: () => {
            const runtime = real.newRuntime();
            const dispose = runtime.dispose.bind(runtime);

            runtime.dispose = () => {
                dispose();
                throw new Error('the close failed');
            };

            return runtime;
        },
    };
}

// Each output weighs more than the memory the instance starts with had room for.
describe('a script that leaves a lot behind', () => {
    it('keeps a variable of three million characters', async () => {
        const output = await outputOf(wasm, 'mandor.variables.set("a", "x".repeat(3e6));');

        expect(output.error).toBeUndefined();
        expect(output.effects).toHaveLength(1);
    });

    it('keeps twenty thousand cases', async () => {
        const source = 'for (let i = 0; i < 20000; i += 1) { mandor.test("t" + i, () => {}); }';

        expect((await outputOf(wasm, source)).tests).toHaveLength(20_000);
    });

    it('keeps fifty thousand lines of console', async () => {
        const source = 'for (let i = 0; i < 50000; i += 1) { console.log("line " + i); }';

        expect((await outputOf(wasm, source)).logs).toHaveLength(50_000);
    });

    it('says the time limit of microtasks that never end', async () => {
        const source = 'function f() { Promise.resolve().then(f); } f();';
        const result = await runScript(await newWasmModule(), inputOf(source), { runMs: 500 });

        expect(result).toMatchObject({ ok: false, fault: 'timeout' });
    });
});

describe('a run whose close fails', () => {
    it('keeps what it read, and says the instance is not to be used again', async () => {
        expect(await runSource(failingClose(wasm), '"read"')).toEqual({
            ok: true,
            value: 'read',
            fault: 'trap',
        });
    });

    it('keeps the output of a script too', async () => {
        const result = await runScript(failingClose(wasm), inputOf('console.log("a");'));

        expect(result).toMatchObject({
            ok: true,
            fault: 'trap',
            output: { logs: [{ level: 'log', text: 'a' }] },
        });
    });

    it('keeps the fault a run already had', async () => {
        const result = await runSource(failingClose(wasm), 'while (true) {}', 100);

        expect(result).toMatchObject({ ok: false, fault: 'timeout' });
    });
});
