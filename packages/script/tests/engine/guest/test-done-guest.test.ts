import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { answeringLink, linkedOutput, okReply, outputOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

async function casesOf(source: string) {
    return (await outputOf(wasm, source)).tests;
}

describe('a case that takes done', () => {
    it('passes on done() and fails on done(error)', async () => {
        const tests = await casesOf(
            'mandor.test("ok", (done) => done());' +
                'mandor.test("ko", (done) => done(new Error("bad")));' +
                'mandor.test("later", async (done) => { await null; done(); });',
        );

        expect(tests).toEqual([
            { name: 'ok', passed: true },
            { name: 'ko', passed: false, message: 'Error: bad' },
            { name: 'later', passed: true },
        ]);
    });

    it('fails when done is never called, with no wait', async () => {
        const output = await outputOf(wasm, 'mandor.test("x", (done) => {});');

        expect(output.tests).toEqual([
            { name: 'x', passed: false, message: 'done() was never called' },
        ]);
        expect(output.error).toBeUndefined();
    });

    it('fails on a throw and on a rejected promise before done', async () => {
        const tests = await casesOf(
            'mandor.test("t", (done) => { throw new Error("thrown"); });' +
                'mandor.test("r", async (done) => { await null; throw new Error("rejected"); });',
        );

        expect(tests).toEqual([
            { name: 't', passed: false, message: 'Error: thrown' },
            { name: 'r', passed: false, message: 'Error: rejected' },
        ]);
    });

    it('waits for done from a send', async () => {
        const output = await linkedOutput(
            wasm,
            answeringLink(() => okReply('')),
            'mandor.test("sent", (done) => { mandor.sendRequest("https://a.test").then(() => done()); });',
        );

        expect(output.tests).toEqual([{ name: 'sent', passed: true }]);
    });
});

describe('a case that cannot run as written', () => {
    it('says it needs a function', async () => {
        const tests = await casesOf('mandor.test("none"); mandor.test("text", "x");');
        const message = 'TypeError: mandor.test needs a function as its second argument';

        expect(tests).toEqual([
            { name: 'none', passed: false, message },
            { name: 'text', passed: false, message },
        ]);
    });

    it('shows a thrown value that is no error', async () => {
        const tests = await casesOf(
            'mandor.test("o", () => { throw { code: 3 }; }); mandor.test("u", () => { throw { a: undefined }; });',
        );

        expect(tests).toEqual([
            { name: 'o', passed: false, message: '{"code":3}' },
            { name: 'u', passed: false, message: '{"a":undefined}' },
        ]);
    });
});
