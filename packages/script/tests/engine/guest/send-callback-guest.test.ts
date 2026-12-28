import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { answeringLink, linkedOutput, okReply } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

async function ran(source: string, reply = okReply('hi')) {
    return linkedOutput(
        wasm,
        answeringLink(() => reply),
        source,
    );
}

describe('sendRequest with a callback', () => {
    it('calls it with no error and the answer, without an await', async () => {
        const output = await ran(
            'mandor.sendRequest("https://a.test", (error, response) => { console.log(error, response.status, response.text()); });',
        );

        expect(output.logs).toEqual([{ level: 'log', text: 'null 200 hi' }]);
    });

    it('calls it with the reason of a request that failed', async () => {
        const output = await ran(
            'mandor.sendRequest({ url: "https://a.test" }, (error, response) => { console.log(error.message, response); });',
            JSON.stringify({ ok: false, message: 'no route' }),
        );

        expect(output.logs).toEqual([{ level: 'log', text: 'no route undefined' }]);
        expect(output.error).toBeUndefined();
    });

    it('runs its tests and can be awaited', async () => {
        const output = await ran(
            'await mandor.sendRequest("https://a.test", () => { mandor.test("in", () => {}); }); console.log("after");',
        );

        expect(output.tests).toEqual([{ name: 'in', passed: true }]);
        expect(output.logs).toEqual([{ level: 'log', text: 'after' }]);
    });

    it('says a throw of the callback that nobody waits for', async () => {
        const output = await ran(
            'mandor.sendRequest("https://a.test", () => { throw new Error("in callback"); });',
        );

        expect(output.logs).toEqual([
            {
                level: 'error',
                notice: 'unhandled-rejection',
                params: { name: 'a request', line: 1, message: 'Error: in callback' },
            },
        ]);
    });
});
