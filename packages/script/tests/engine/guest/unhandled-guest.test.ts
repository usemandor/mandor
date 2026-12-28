import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { answeringLink, linkedOutput, okReply, outputOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

function unhandled(line: number, message: string) {
    return {
        level: 'error',
        notice: 'unhandled-rejection',
        params: { name: 'a request', line, message },
    };
}

async function logsOf(source: string) {
    const output = await outputOf(wasm, source);

    expect(output.error).toBeUndefined();

    return output.logs;
}

describe('a rejection nobody waits for', () => {
    it('is said with the script and the line, after an await too', async () => {
        const logs = await logsOf(
            '(async () => {\n    await null;\n    throw new Error("late");\n})();',
        );

        expect(logs).toEqual([unhandled(3, 'Error: late')]);
    });

    it.each([
        ['a declaration', 'run();\nasync function run() {\n    throw new Error("x");\n}', 3],
        [
            'an expression',
            'const run = async function () {\n    throw new Error("x");\n};\nrun();',
            2,
        ],
        ['an arrow with no block', 'const run = async () =>\n    missing.value;\nrun();', 2],
        [
            'a method',
            'const api = {\n    async run() { throw new Error("x"); },\n};\napi.run();',
            2,
        ],
        [
            'forEach',
            '[1].forEach(async () => {\n    await null;\n    throw new Error("x");\n});',
            3,
        ],
    ])('is said from %s', async (_name, source, line) => {
        const [log] = await logsOf(source);

        expect(log).toMatchObject({ notice: 'unhandled-rejection', params: { line } });
    });

    it('is said alike for Promise.reject, with an error or a value', async () => {
        expect(await logsOf('\nPromise.reject(new Error("e"));')).toEqual([
            unhandled(2, 'Error: e'),
        ]);
        expect(await logsOf('\n\nPromise.reject("v");')).toEqual([unhandled(3, 'v')]);
    });

    it('says nothing of one that is waited for, caught or handed to a case', async () => {
        const logs = await logsOf(
            'const fail = async () => { throw new Error("x"); };' +
                'try { await fail(); } catch {}' +
                'await fail().catch(() => {});' +
                'await Promise.allSettled([fail(), fail()]);' +
                'async function relay() { return fail(); }' +
                'relay().then(undefined, () => {});' +
                'mandor.test("case", async () => { await fail(); });',
        );

        expect(logs).toEqual([]);
    });

    it('leaves a function the shape it had', async () => {
        const logs = await logsOf(
            'async function two(a, b) { return [this, arguments.length]; }\n' +
                'const one = async (value) => ({ value });\n' +
                'class Base { async hi() { return "hi"; } }\n' +
                'class Child extends Base { async hi() { return await super.hi(); } }\n' +
                'console.log(two.name, two.length, one.length, await one((1, 2)), (await two.call("me", 1))[1], await new Child().hi());\n' +
                'mandor.test("done", async (done) => { done(); });\n' +
                'console.log(await (async x => x + 1)(1), await (async () => (1, 2))());',
        );

        expect(logs).toEqual([
            { level: 'log', text: 'two 2 1 {"value":2} 1 hi' },
            { level: 'log', text: '2 2' },
        ]);
    });

    it('says the error of a case declared in an answer', async () => {
        const output = await linkedOutput(
            wasm,
            answeringLink(() => okReply('')),
            'mandor.sendRequest("https://a.test").then(async () => {\n    throw new Error("in then");\n});',
        );

        expect(output.logs).toEqual([unhandled(2, 'Error: in then')]);
    });
});
