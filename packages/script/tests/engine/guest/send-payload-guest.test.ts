import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';

import { answeringLink, linkedOutput, okReply } from './support.js';
import { lineOf } from '../../support/line-of.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

type Outcome = { sent: unknown[]; lines: ReturnType<typeof lineOf>[] };

async function sendOf(options: string): Promise<Outcome> {
    const link = answeringLink(() => okReply('x'));
    const output = await linkedOutput(
        wasm,
        link,
        `try { await mandor.sendRequest(${options}); } catch (e) { console.log(e.name + ': ' + e.message); }`,
    );

    return {
        sent: link.sent.map(({ payload }) => JSON.parse(payload) as unknown),
        lines: output.logs.map(lineOf),
    };
}

const URL = 'https://a.test/x';
const TYPE = 'Content-Type';

describe('sendRequest written the way Postman writes it', () => {
    it.each([
        ['as text', `'${URL}'`],
        ['as a url object', `{ url: { raw: '${URL}', host: ['a', 'test'] } }`],
    ])('takes the url %s', async (_how, options) => {
        expect(await sendOf(options)).toEqual({
            lines: [],
            sent: [{ url: URL, method: 'GET', headers: [] }],
        });
    });

    it.each([
        ['an object', `header: { 'X-A': 1, 'X-B': 'two' }`],
        [
            'a list',
            `header: [{ key: 'X-A', value: 1 }, { key: 'Off', value: '0', disabled: true }, { key: 'X-B', value: 'two' }]`,
        ],
        ['a text', `header: 'X-A: 1\\n\\nX-B:two\\n'`],
    ])('takes the headers written as %s', async (_how, header) => {
        const { sent } = await sendOf(`{ url: '${URL}', ${header} }`);

        expect(sent).toEqual([
            {
                url: URL,
                method: 'GET',
                headers: [
                    { name: 'X-A', value: '1' },
                    { name: 'X-B', value: 'two' },
                ],
            },
        ]);
    });

    it('sends the text of a raw body', async () => {
        const { sent } = await sendOf(
            `{ url: '${URL}', method: 'POST', body: { mode: 'raw', raw: '{"a":1}', options: {} } }`,
        );

        expect(sent).toEqual([{ url: URL, method: 'POST', headers: [], body: '{"a":1}' }]);
    });

    it.each([
        ['json', [{ name: TYPE, value: 'application/json' }]],
        ['text', []],
        ['toString', []],
    ])('says a raw body told to be %s is of its type', async (language, headers) => {
        const { sent } = await sendOf(
            `{ url: '${URL}', body: { mode: 'raw', raw: '1', options: { raw: { language: '${language}' } } } }`,
        );

        expect(sent).toMatchObject([{ body: '1', headers }]);
    });

    it('encodes the fields of an urlencoded body and says what they are', async () => {
        const { sent } =
            await sendOf(`{ url: '${URL}', method: 'POST', body: { mode: 'urlencoded', urlencoded: [
    { key: 'a b', value: 'c&d' }, { key: 'off', value: '1', disabled: true }, { key: 'empty' },
] } }`);

        expect(sent).toEqual([
            {
                url: URL,
                method: 'POST',
                headers: [{ name: TYPE, value: 'application/x-www-form-urlencoded' }],
                body: 'a+b=c%26d&empty=',
            },
        ]);
    });

    it('keeps the content type the script wrote', async () => {
        const { sent } = await sendOf(
            `{ url: '${URL}', header: { 'content-type': 'text/x' }, body: { mode: 'urlencoded', urlencoded: [] } }`,
        );

        expect(sent).toMatchObject([{ headers: [{ name: 'content-type', value: 'text/x' }] }]);
    });

    it('writes a graphql body as the JSON a server reads', async () => {
        const { sent } = await sendOf(
            `{ url: '${URL}', method: 'POST', body: { mode: 'graphql', graphql: { query: '{ me }', variables: '{"id":1}' } } }`,
        );

        expect(sent).toEqual([
            {
                url: URL,
                method: 'POST',
                headers: [{ name: TYPE, value: 'application/json' }],
                body: '{"query":"{ me }","variables":{"id":1}}',
            },
        ]);
    });

    it('sends no body while the body is off', async () => {
        const { sent } = await sendOf(
            `{ url: '${URL}', body: { mode: 'raw', raw: 'x', disabled: true } }`,
        );

        expect(sent).toEqual([{ url: URL, method: 'GET', headers: [] }]);
    });

    it('sends an object that is not a Postman body as the text it shows', async () => {
        const { sent } = await sendOf(`{ url: '${URL}', body: { mode: 'raw', id: 1 } }`);

        expect(sent).toMatchObject([{ body: '{"mode":"raw","id":1}' }]);
    });

    it.each([
        ['a formdata body', `body: { mode: 'formdata', formdata: [] }`, 'formdata'],
        ['a file body', `body: { mode: 'file', file: { src: 'a' } }`, 'file'],
        [
            'fields that are no list',
            `body: { mode: 'urlencoded', urlencoded: 'a=1' }`,
            'urlencoded',
        ],
        ['graphql with no query', `body: { mode: 'graphql', graphql: {} }`, 'query'],
        [
            'graphql variables that are no JSON',
            `body: { mode: 'graphql', graphql: { query: '{ me }', variables: '{' } }`,
            'variables',
        ],
        ['a header line with no colon', `header: 'X-A'`, 'header'],
        ['a header with no name', `header: [{ value: '1' }]`, 'header'],
        ['an auth of its own', `auth: { type: 'bearer' }`, 'auth'],
        ['a proxy', `proxy: { host: 'p' }`, 'proxy'],
        ['a certificate', `certificate: { key: {} }`, 'certificate'],
    ])('refuses %s and sends nothing', async (_what, written, named) => {
        const { lines, sent } = await sendOf(`{ url: '${URL}', ${written} }`);

        expect(sent).toEqual([]);
        expect(lines).toEqual([
            expect.stringMatching(new RegExp(`^TypeError: .*${named}`)) as string,
        ]);
    });
});
