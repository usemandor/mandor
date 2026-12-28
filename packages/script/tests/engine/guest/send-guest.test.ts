import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';

import { answeringLink, linkedOutput, okReply, outputAt, type RecordedLink } from './support.js';
import { lineOf } from '../../support/line-of.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

async function logs(link: RecordedLink, source: string): Promise<ReturnType<typeof lineOf>[]> {
    return (await linkedOutput(wasm, link, source)).logs.map(lineOf);
}

function payloads(link: RecordedLink): unknown[] {
    return link.sent.map(({ payload }) => JSON.parse(payload) as unknown);
}

describe('sendRequest', () => {
    it('sends the request as text and resolves with the answer as a response', async () => {
        const link = answeringLink(() => okReply('{"a":1}', 201));
        const lines = await logs(
            link,
            `const r = await mandor.sendRequest({ url: 'https://a.test/x', method: 'POST', headers: { 'X-A': 1 }, body: 'hi' });
console.log(r.status, r.time, r.text(), r.json().a, r.headers.get('Content-Type'));`,
        );

        expect(lines).toEqual(['201 12 {"a":1} 1 text/plain']);
        expect(payloads(link)).toEqual([
            {
                url: 'https://a.test/x',
                method: 'POST',
                headers: [{ name: 'X-A', value: '1' }],
                body: 'hi',
            },
        ]);
    });

    it('defaults to GET with no headers and no body, and accepts headers as a list', async () => {
        const link = answeringLink(() => okReply(undefined));

        await logs(link, "await mandor.sendRequest({ url: 'https://a.test' });");
        await logs(
            link,
            "await mandor.sendRequest({ url: 'https://a.test', headers: [{ name: 'A', value: 'b' }] });",
        );

        expect(payloads(link)).toEqual([
            { url: 'https://a.test', method: 'GET', headers: [] },
            { url: 'https://a.test', method: 'GET', headers: [{ name: 'A', value: 'b' }] },
        ]);
    });

    it('says once that a body too large to read is not there', async () => {
        const link = answeringLink(() => okReply(undefined));

        expect(
            await logs(
                link,
                `const r = await mandor.sendRequest({ url: 'https://a.test' });
console.log(String(r.text()), String(r.json()));`,
            ),
        ).toEqual([{ level: 'warn', notice: 'response-body-unreadable' }, 'undefined undefined']);
    });

    it('rejects with the reason main gives', async () => {
        const link = answeringLink(() =>
            JSON.stringify({ ok: false, message: 'connection refused' }),
        );

        expect(
            await logs(
                link,
                `try { await mandor.sendRequest({ url: 'https://a.test' }); } catch (e) { console.log(e.name + ': ' + e.message); }`,
            ),
        ).toEqual(['Error: connection refused']);
    });

    it.each([['undefined'], ['null'], ['5'], ['{}'], ['{ url: 5 }'], ['{ url: {} }']])(
        'rejects %s without sending anything',
        async (options) => {
            const link = answeringLink(() => okReply('x'));
            const lines = await logs(
                link,
                `try { await mandor.sendRequest(${options}); } catch (e) { console.log(e.name); }`,
            );

            expect(lines).toEqual(['TypeError']);
            expect(link.sent).toEqual([]);
        },
    );

    it('rejects a list of headers that holds something else than headers', async () => {
        const link = answeringLink(() => okReply('x'));
        const lines = await logs(
            link,
            `try { await mandor.sendRequest({ url: 'https://a.test', headers: [null] }); } catch (e) { console.log('rejected'); }`,
        );

        expect(lines).toEqual(['rejected']);
        expect(link.sent).toEqual([]);
    });

    it('does not leave the way out in reach of the script', async () => {
        const link = answeringLink(() => okReply('x'));

        expect(await logs(link, 'console.log(typeof globalThis.mandorSend);')).toEqual([
            'undefined',
        ]);
    });

    it('rejects where the run has no link to main', async () => {
        const output = await outputAt(
            wasm,
            'onBeforeRequest',
            `mandor.sendRequest({ url: 'https://a.test' }).catch((e) => console.log(e.message));`,
        );

        expect(output.logs.map(lineOf)).toEqual(['sendRequest is not available here']);
    });

    it('waits for several at once, and asks main to wait once for each', async () => {
        const link = answeringLink((payload) =>
            okReply((JSON.parse(payload) as { url: string }).url),
        );
        const lines = await logs(
            link,
            `const [a, b] = await Promise.all([
    mandor.sendRequest({ url: 'one' }),
    mandor.sendRequest({ url: 'two' }),
]);
console.log(a.text(), b.text());`,
        );

        expect(lines).toEqual(['one two']);
        expect(link.sent.map(({ sendId }) => sendId)).toEqual(['1', '2']);
        expect(link.waits).toBe(2);
    });
});

/** What says an unattended rejection in the console is `promise-guest`. */
describe('sendRequest that nobody awaits', () => {
    it('keeps the run going until the answer and what hangs from it are done', async () => {
        const link = answeringLink(() => okReply('abc'));
        const output = await linkedOutput(
            wasm,
            link,
            `mandor.sendRequest({ url: 'https://a.test' }).then((r) => mandor.variables.set('token', r.text()));`,
        );

        expect(output.effects).toEqual([expect.objectContaining({ name: 'token', value: 'abc' })]);
    });

    it('follows a send made from the answer of another', async () => {
        const link = answeringLink((payload) =>
            okReply((JSON.parse(payload) as { url: string }).url),
        );

        expect(
            await logs(
                link,
                `mandor.sendRequest({ url: 'one' }).then((first) => {
    mandor.sendRequest({ url: 'two' }).then((second) => console.log(first.text(), second.text()));
});`,
            ),
        ).toEqual(['one two']);
    });

    it.each([
        [
            'inside what hangs from the send',
            `mandor.sendRequest({ url: 'a' }).then(() => missing.bar);`,
        ],
        ['of the send itself', `mandor.sendRequest(null);`],
        ['of a chain off any promise', `Promise.resolve().then(() => missing.bar);`],
        [
            'of a promise made by the script',
            `new Promise((_, reject) => reject(new Error('missing')));`,
        ],
        [
            'of several waited together',
            `Promise.all([mandor.sendRequest({ url: 'a' }).then(() => missing.bar)]);`,
        ],
        [
            'of what an async function sends',
            `const run = async () => missing.bar;\nmandor.sendRequest({ url: 'a' }).then(run);`,
        ],
    ])('says in the console the error %s', async (_where, source) => {
        const output = await linkedOutput(
            wasm,
            answeringLink(() => okReply('x')),
            source,
        );

        expect(output.logs).toEqual([
            expect.objectContaining({
                level: 'error',
                params: expect.objectContaining({
                    message: expect.stringContaining('Error') as string,
                }) as unknown,
            }),
        ]);
        expect(output).not.toHaveProperty('error');
    });

    it.each([
        [
            'attended after other waits',
            `const sent = mandor.sendRequest(null);
await mandor.sendRequest({ url: 'a' });
sent.catch(() => undefined);`,
        ],
        [
            'awaited inside try',
            `const chain = mandor.sendRequest({ url: 'a' }).then(() => missing.bar);
try { await chain; } catch {}`,
        ],
        [
            'returned by an async function that is awaited',
            `const run = async () => mandor.sendRequest(null);
try { await run(); } catch {}`,
        ],
        [
            'waited together inside try',
            `try { await Promise.all([Promise.reject(new Error('x'))]); } catch {}`,
        ],
    ])('says nothing of a rejection %s', async (_how, source) => {
        expect(
            await logs(
                answeringLink(() => okReply('x')),
                source,
            ),
        ).toEqual([]);
    });

    it('does not hang on a promise that never settles after the answer', async () => {
        const output = await linkedOutput(
            wasm,
            answeringLink(() => okReply('x')),
            `mandor.sendRequest({ url: 'a' }).then(() => new Promise(() => {}));
console.log(Promise.name, new Promise(() => {}) instanceof Promise);`,
        );

        expect(output.logs.map(lineOf)).toEqual(['Promise true']);
        expect(output).not.toHaveProperty('error');
    });
});
