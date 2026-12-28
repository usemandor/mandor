import { beforeAll, describe, expect, it } from 'vitest';

import { runScript } from '../../../src/engine/run-script.js';
import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { consoleOf, inputOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

describe('queueMicrotask', () => {
    it('runs after the code that runs now, in the order of the jobs', async () => {
        await expect(
            consoleOf(
                wasm,
                `const order = [];
                Promise.resolve().then(() => order.push('then'));
                queueMicrotask(() => order.push('micro'));
                order.push('now');
                await null;
                await null;
                console.log(order.join());`,
            ),
        ).resolves.toEqual(['now,then,micro']);
    });

    it('reports what the function throws, and takes nothing but a function', async () => {
        const thrown = await runScript(
            wasm,
            inputOf(`queueMicrotask(() => { throw new Error('loose'); }); await null;`),
        );

        expect(thrown.ok && thrown.output.error?.message).toBe('loose');
        await expect(
            consoleOf(wasm, `try { queueMicrotask(1); } catch (e) { console.log(e.name); }`),
        ).resolves.toEqual(['TypeError']);
    });
});
