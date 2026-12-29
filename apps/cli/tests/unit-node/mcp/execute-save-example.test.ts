// `send_request` with "saveExample" (`answer-example.ts`): the real answer of a real server
// becomes an example of its request, whole, with every secret hidden, in its own commit.
import { readFile } from 'node:fs/promises';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { RequestItem } from '@mandor/schema';
import { itemFile } from '@mandor/store-fs';

import { echoIn } from '../support/charset-echo.js';
import { type CliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';
import { SECRET } from '../support/runs.js';

let fixture: CliFixture;
let session: McpSession;
let server: Server;
let origin: string;
/** The answer of `/held`, kept until the test lets it go. */
let held: Promise<ServerResponse>;
let arrived: (response: ServerResponse) => void;

const BIG = 'x'.repeat(100 * 1024);
const HUGE = 'x'.repeat(2 * 1024 * 1024);

function answerJson(response: ServerResponse, status: number, body: unknown): void {
    response.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'set-cookie': 'sid=abc123; HttpOnly',
        'x-session-id': 'abc123',
        'x-auth-token': 'abc123',
        'x-request-id': 'r-1',
    });
    response.end(JSON.stringify(body));
}

const ROUTES: Record<string, (response: ServerResponse, key: string) => void> = {
    '/ok': (response, key) => {
        answerJson(response, 201, { id: 1, seen: key });
    },
    '/big': (response) => {
        answerJson(response, 200, { pad: BIG });
    },
    '/huge': (response) => {
        answerJson(response, 200, { pad: HUGE });
    },
    '/bytes': (response) => {
        response.writeHead(200, { 'content-type': 'image/png' });
        response.end(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 255, 254]));
    },
    '/empty': (response) => {
        response.writeHead(204);
        response.end();
    },
    '/latin': echoIn('iso-8859-1', 'año'),
    '/wide': echoIn('utf-16le', 'a'),
    '/held': (response) => {
        arrived(response);
    },
};

async function serve(): Promise<void> {
    held = new Promise((resolve) => {
        arrived = resolve;
    });
    server = createServer((request, response) => {
        const path = new URL(request.url ?? '', origin).pathname;

        ROUTES[path]?.(response, String(request.headers['x-key'] ?? ''));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

async function request(route: string, fields: Partial<RequestItem> = {}): Promise<string> {
    const name = route.slice(1);

    await fixture.request(`kept/${name}`, { url: `${origin}${route}`, ...fields });

    return `${WORKSPACE}/kept/${name}`;
}

const committed = committedFixtures('request', (built) =>
    built.file('kept/collection.yaml', 'name: Kept\n'),
);

beforeEach(async () => {
    await serve();
    fixture = await committed();
    session = await startMcpSession(fixture.appData, {
        allow: { execute: true, secretsEnv: true },
        env: { MANDOR_VAR_TOKEN: SECRET },
    });
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
});

const SENT = z.object({
    status: z.number().nullable(),
    passed: z.boolean(),
    savedExample: z.object({
        saved: z.boolean(),
        reason: z.string().optional(),
        name: z.string().optional(),
        hash: z.string().optional(),
        committed: z.boolean().optional(),
        contract: z.object({ result: z.string() }).optional(),
    }),
});

const EXAMPLE = z.object({
    name: z.string(),
    status: z.string(),
    contentType: z.string(),
    body: z.string(),
    headers: z.array(z.record(z.string(), z.string())).optional(),
    cookies: z.unknown().optional(),
    schema: z.string().optional(),
    request: z.object({ query: z.array(z.object({ key: z.string() })) }).optional(),
});

const ITEM = z.object({
    hash: z.string(),
    item: z.object({ examples: z.array(EXAMPLE).default([]) }),
});

function send(id: string, saveExample: object) {
    return session.json('send_request', { id, saveExample }, SENT);
}

async function read(id: string) {
    const { hash, item } = await session.json('get_item', { id }, ITEM);

    return { hash, examples: item.examples };
}

async function fileOf(id: string): Promise<string> {
    const [, ...path] = id.split('/');

    return readFile(itemFile(fixture.root, WORKSPACE, path.join('/')), 'utf8');
}

describe('keeping the answer of a send as an example', () => {
    it('writes status, type, useful headers, body and the schema it tells, in a commit', async () => {
        const id = await request('/ok', {
            query: [
                { key: 'fields', value: 'id', enabled: true },
                { key: 'page', value: '2', enabled: false },
            ],
        });
        const sent = await send(id, { name: 'Created' });
        const item = await read(id);
        const [example] = item.examples;

        expect(sent).toMatchObject({
            status: 201,
            savedExample: { saved: true, name: 'Created', hash: item.hash, committed: true },
        });
        expect(sent.savedExample.contract).toEqual({ result: 'matches' });
        expect(example).toMatchObject({
            status: '201',
            contentType: 'application/json',
            body: '{\n  "id": 1,\n  "seen": ""\n}',
            request: { query: [{ key: 'fields' }] },
        });
        expect(example?.headers?.map(({ name }) => name)).toEqual(['content-type', 'x-request-id']);
        expect(example?.cookies).toBeUndefined();
        expect(JSON.parse(example?.schema ?? '{}')).toMatchObject({ required: ['id', 'seen'] });
        expect(await fileOf(id)).not.toContain('abc123');
        expect(lastCommit(fixture.root)).toContain('ok');
    });

    it('hides a secret the server repeats, and says when the kept body left its schema', async () => {
        const id = await request('/ok', {
            headers: [{ key: 'x-key', value: '{{token}}', enabled: true }],
        });
        // The real value meets it, and what hides it in the example does not.
        const schema = JSON.stringify({ properties: { seen: { pattern: '^tok_' } } });
        const sent = await send(id, { name: 'Echo', schema });
        const [example] = (await read(id)).examples;

        expect(example?.body).toBe('{\n  "id": 1,\n  "seen": "[redacted]"\n}');
        expect(await fileOf(id)).not.toContain(SECRET);
        expect(sent.savedExample.contract?.result).toBe('differs');
    });

    it.each([
        ['/latin', 'año'],
        ['/wide', 'a'],
    ])('reads %s in its charset, and hides the secret it spells there', async (route, n) => {
        const id = await request(route, {
            headers: [{ key: 'x-key', value: '{{token}}', enabled: true }],
        });
        const sent = await session.json(
            'send_request',
            { id, saveExample: { name: 'Echo' } },
            z.object({ response: z.object({ body: z.object({ text: z.string() }) }) }),
        );
        const [example] = (await read(id)).examples;
        const told = { n, seen: '[redacted]' };

        expect(JSON.parse(sent.response.body.text)).toEqual(told);
        expect(JSON.parse(example?.body ?? '{}')).toEqual(told);
        expect(await fileOf(id)).not.toContain(SECRET);
    });

    it('keeps a body whole past what the answer shows of it', async () => {
        const id = await request('/big');

        await send(id, { name: 'All' });

        const [example] = (await read(id)).examples;

        expect(JSON.parse(example?.body ?? '{}')).toEqual({ pad: BIG });
    });

    it('writes over the example of the same name, keeping its schema and what was not sent', async () => {
        const schema = '{"required":["id"]}';
        const id = await request('/ok', {
            examples: [
                {
                    name: 'Created',
                    status: '200',
                    contentType: 'text/plain',
                    body: 'old',
                    headers: [{ name: 'X-Request-Id', value: 'old', description: 'Who asked.' }],
                    cookies: [{ name: 'theirs', value: '1', httpOnly: false, secure: false }],
                    schema,
                },
            ],
        });

        await send(id, { name: 'Created' });

        const item = await read(id);

        expect(item.examples).toHaveLength(1);
        expect(item.examples[0]).toMatchObject({
            status: '201',
            schema,
            cookies: [{ name: 'theirs' }],
        });
        expect(item.examples[0]?.request).toBeUndefined();
        expect(item.examples[0]?.headers?.[1]).toMatchObject({ description: 'Who asked.' });
    });

    it('keeps an answer with no body as an empty one', async () => {
        const id = await request('/empty');
        const sent = await send(id, { name: 'Gone' });

        expect(sent.savedExample.saved).toBe(true);
        expect((await read(id)).examples[0]).toMatchObject({ status: '204', body: '' });
    });

    it.each([
        ['/huge', 'too large'],
        ['/bytes', 'not text'],
    ])('keeps nothing of %s, and says why', async (route, reason) => {
        const id = await request(route);
        const sent = await send(id, { name: 'No' });

        expect(sent.savedExample).toEqual({
            saved: false,
            reason: expect.stringContaining(reason) as string,
        });
        expect((await read(id)).examples).toEqual([]);
    });

    it('keeps nothing when no answer came', async () => {
        const id = `${WORKSPACE}/kept/gone`;

        await fixture.request('kept/gone', { url: 'http://127.0.0.1:1/' });

        const sent = await send(id, { name: 'No' });

        expect(sent).toMatchObject({ passed: false, savedExample: { saved: false } });
    });

    it('does not write over a request that changed while it was being sent', async () => {
        const id = await request('/held');
        const sending = send(id, { name: 'Late' });
        const response = await held;

        await fixture.request('kept/held', { url: `${origin}/held`, description: 'Edited' });
        answerJson(response, 200, { id: 1 });

        const sent = await sending;

        expect(sent).toMatchObject({ status: 200, savedExample: { saved: false } });
        expect(sent.savedExample.reason).toContain('changed');
        expect(await fileOf(id)).toContain('Edited');
        expect((await read(id)).examples).toEqual([]);
    });
});
