// send_request answers what really left, with every secret hidden however it was written:
// `sent-view.ts`.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

/** Long and full of what a url, base64 and JSON each write their own way. */
const SECRET = 'p@ss w0rd/+&=?"secret';

const SENT = z.object({
    request: z
        .object({
            method: z.string(),
            url: z.string(),
            headers: z.array(z.tuple([z.string(), z.string()])),
            body: z
                .union([
                    z.object({ text: z.string(), bytes: z.number(), truncated: z.boolean() }),
                    z.object({ omitted: z.literal('binary'), bytes: z.number() }),
                ])
                .nullable(),
        })
        .optional(),
});

/** Past the size a file is held up to: it is read while it goes out. */
const BIG = 2 * 1024 * 1024;

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    session = await startMcpSession(fixture.appData, { allow: { execute: true } });
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function send(args: Record<string, unknown> = {}) {
    return session.call('send_request', { id: 'payments/orders/list', ...args });
}

async function sentOf(args: Record<string, unknown> = {}) {
    const answer = await send(args);

    return SENT.parse(JSON.parse(answer.text)).request;
}

/** Every way the secret may be written: as typed, in a url, in base64 and inside JSON. */
function spellings(): string[] {
    return [
        SECRET,
        encodeURIComponent(SECRET),
        new URLSearchParams([['', SECRET]]).toString().slice(1),
        Buffer.from(SECRET).toString('base64'),
        Buffer.from(`ada:${SECRET}`).toString('base64'),
        JSON.stringify(SECRET).slice(1, -1),
    ];
}

describe('the request send_request says left', () => {
    it('is the method, url, headers and body that left', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            method: 'POST',
            url: '{{baseUrl}}/orders?page=2',
            headers: [{ enabled: true, key: 'x-team', value: 'payments' }],
            body: { type: 'json', content: '{"total":1}' },
        });

        const sent = await sentOf();

        expect(sent?.method).toBe('POST');
        expect(sent?.url).toBe(`${fixture.origin}/orders?page=2`);
        expect(sent?.headers).toEqual(expect.arrayContaining([['x-team', 'payments']]));
        expect(sent?.body).toEqual({ text: '{"total":1}', bytes: 11, truncated: false });
    });

    it('hides a secret wherever it went, in every way it can be written', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            method: 'POST',
            url: '{{baseUrl}}/orders/:key',
            pathParams: [{ enabled: true, key: 'key', value: '{{token}}' }],
            query: [{ enabled: true, key: 'key', value: '{{token}}' }],
            headers: [{ enabled: true, key: 'x-key', value: '{{token}}' }],
            auth: { type: 'basic', username: 'ada', password: '{{token}}' },
            body: { type: 'urlencoded', fields: [{ enabled: true, key: 'k', value: '{{token}}' }] },
        });

        const answer = await send({ variables: { token: SECRET } });

        expect(fixture.received[0]?.headers['x-key']).toBe(SECRET);

        for (const spelling of spellings()) {
            expect(answer.text).not.toContain(spelling);
        }

        const { request: sent } = SENT.parse(JSON.parse(answer.text));

        expect(sent?.url).toContain('[redacted]?key=[redacted]');
        expect(sent?.headers).toEqual(
            expect.arrayContaining([
                ['x-key', '[redacted]'],
                ['Authorization', '[redacted]'],
            ]),
        );
        expect(sent?.body).toMatchObject({ text: 'k=[redacted]' });
    });

    it('cuts a long body where an answer is cut, with no start of a secret left', async () => {
        const content = `${'x'.repeat(32 * 1024 - 4)}{{token}}`;

        await fixture.request('orders/list', {
            name: 'List',
            method: 'POST',
            url: '{{baseUrl}}/orders',
            body: { type: 'text', content },
        });

        const sent = await sentOf({ variables: { token: SECRET } });

        expect(sent?.body).toMatchObject({
            truncated: true,
            bytes: 32 * 1024 - 4 + SECRET.length,
        });
        expect(JSON.stringify(sent?.body)).not.toContain(SECRET.slice(0, 4));
    });

    it('says a body that is no text only by its size', async () => {
        await writeFile(join(fixture.root, 'blob.bin'), Uint8Array.from([0xff, 0xfe, 0x00]));
        await fixture.request('orders/list', {
            name: 'List',
            method: 'POST',
            url: '{{baseUrl}}/orders',
            body: { type: 'binary', file: 'blob.bin' },
        });

        const sent = await sentOf();

        expect(sent?.body).toEqual({ omitted: 'binary', bytes: 3 });
    });

    it('says of a big file only the size of what left', async () => {
        await writeFile(join(fixture.root, 'big.bin'), Buffer.alloc(BIG, 'a'));
        await fixture.request('orders/list', {
            name: 'List',
            method: 'POST',
            url: '{{baseUrl}}/orders',
            body: { type: 'binary', file: 'big.bin' },
        });

        const sent = await sentOf();

        expect(sent?.body).toEqual({ omitted: 'binary', bytes: BIG });
    });

    it('shows of a form with a big file what was typed, with the size that left', async () => {
        await writeFile(join(fixture.root, 'big.bin'), Buffer.alloc(BIG, 'a'));
        await fixture.request('orders/list', {
            name: 'List',
            method: 'POST',
            url: '{{baseUrl}}/orders',
            body: {
                type: 'form',
                fields: [
                    { enabled: true, key: 'token', value: '{{token}}', kind: 'text' },
                    { enabled: true, key: 'photo', value: 'big.bin', kind: 'file' },
                ],
            },
        });

        const sent = await sentOf({ variables: { token: SECRET } });

        const body = z
            .object({ text: z.string(), bytes: z.number(), truncated: z.literal(true) })
            .parse(sent?.body);

        expect(body.text).toContain('filename="big.bin"');
        expect(body.text).toContain('[redacted]');
        expect(body.text).not.toContain('aaaaaaaa');
        expect(body.bytes).toBeGreaterThan(BIG);
    });

    it('says nothing was sent when the request was refused before leaving', async () => {
        await fixture.request('orders/list', { name: 'List', url: 'http://{{nowhere}}/x' });

        await expect(sentOf()).resolves.toBeUndefined();
    });
});
