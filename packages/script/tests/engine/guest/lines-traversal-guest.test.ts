import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { answeringLink, consoleOf, linkedOutput, okReply, outputAt } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

const HEADERS = [
    { name: 'content-type', value: 'application/json' },
    { name: 'set-cookie', value: 'a=1' },
    { name: 'Set-Cookie', value: 'b=2' },
];

const AS_OBJECT = '{"content-type":"application/json","set-cookie":["a=1","b=2"]}';

async function atResponse(source: string): Promise<string[]> {
    const output = await outputAt(wasm, 'onResponse', source, {
        response: { status: 200, headers: HEADERS, text: '', timeMs: 1, bodyBytes: 0 },
    });

    return output.logs.map((log) => ('text' in log ? log.text : log.notice));
}

describe('the lines of a header list or a query', () => {
    it('are printed and written by JSON as an object of their names', async () => {
        const lines = await atResponse(
            'console.log(mandor.response.headers); console.log(JSON.stringify(mandor.response.headers));',
        );

        expect(lines).toEqual([AS_OBJECT, AS_OBJECT]);
    });

    it('keeps every value of a name that repeats', async () => {
        const lines = await atResponse(
            'console.log(mandor.response.headers.toObject()["set-cookie"]);',
        );

        expect(lines).toEqual(['["a=1","b=2"]']);
    });

    it('walks every line with forEach and with for of', async () => {
        const lines = await atResponse(
            'mandor.response.headers.forEach((value, name) => console.log(name, value));' +
                'for (const [name, value] of mandor.response.headers) { console.log(name, value); }',
        );
        const walked = ['content-type application/json', 'set-cookie a=1', 'Set-Cookie b=2'];

        expect(lines).toEqual([...walked, ...walked]);
    });

    it('lower-cases the names of headers and keeps those of the query', async () => {
        const lines = await consoleOf(
            wasm,
            'console.log(mandor.request.headers.toObject(), mandor.request.query.toObject());',
            {
                request: {
                    url: 'https://a.test',
                    method: 'GET',
                    headers: [{ name: 'X-Id', value: '1' }],
                    query: [
                        { name: 'Page', value: '2' },
                        { name: '__proto__', value: 'x' },
                    ],
                },
            },
        );

        expect(lines).toEqual(['{"x-id":"1"} {"Page":"2","__proto__":"x"}']);
    });

    it('reads what the script wrote after', async () => {
        const lines = await consoleOf(
            wasm,
            'mandor.request.headers.set("X-New", "n"); console.log(mandor.request.headers);',
            { request: { url: 'https://a.test', method: 'GET', headers: [], query: [] } },
        );

        expect(lines).toEqual(['{"x-new":"n"}']);
    });

    it('are the same on the answer of sendRequest', async () => {
        const output = await linkedOutput(
            wasm,
            answeringLink(() => okReply('')),
            'const r = await mandor.sendRequest("https://a.test"); console.log(r.headers);',
        );

        expect(output.logs).toEqual([{ level: 'log', text: '{"content-type":"text/plain"}' }]);
    });
});
