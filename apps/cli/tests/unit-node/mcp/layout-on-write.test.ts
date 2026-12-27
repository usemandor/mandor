// The JSON an agent sends in one line is kept laid out, through the tools: `schema-layout.ts`,
// `body-layout.ts` and `keep-format.ts`.
import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string() });

const EXAMPLE = z.object({
    body: z.string(),
    request: z.object({ body: z.object({ content: z.string() }).optional() }).optional(),
});

const READ = z.object({
    hash: z.string(),
    item: z.object({
        body: z.object({ content: z.string() }).optional(),
        payload: z.string().optional(),
        graphql: z.object({ query: z.string(), variables: z.string() }).optional(),
        examples: z.array(EXAMPLE).optional(),
    }),
});

const ONE_LINE = '{"a":1,"list":[1,2]}';

const LAID_OUT = '{\n  "a": 1,\n  "list": [\n    1,\n    2\n  ]\n}';

/** No JSON to a parser until `{{count}}` is filled, so it is left as it came. */
const UNQUOTED = '{"b":12345678901234567890,"a":1.50,"n":{{count}},"e":"\\u00e1"}';

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
    await seedOrders(fixture);
    await initRepo(fixture.root);
    await initRepo(fixture.realtimeRoot);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

async function read(id: string): Promise<z.infer<typeof READ>> {
    return session.json('get_item', { id }, READ);
}

function request(fields: Record<string, unknown>) {
    const sent = { parent: 'payments/orders', name: 'Refund', ...fields };

    return session.json('create_request', sent, WRITTEN);
}

function json(content: string) {
    return { body: { type: 'json', content } };
}

async function events(): Promise<string> {
    const made = await session.json(
        'create_collection',
        { workspace: 'Chat', name: 'Events' },
        z.object({ id: z.string() }),
    );

    return made.id;
}

describe('the body of a request written in one line', () => {
    it('is kept laid out, and the hash answered is that of what was kept', async () => {
        const made = await request(json(ONE_LINE));
        const held = await read(made.id);

        expect(held.item.body?.content).toBe(LAID_OUT);
        expect(held.hash).toBe(made.hash);
    });

    it('is laid out by an update too', async () => {
        const made = await request({});

        await session.json(
            'update_request',
            { id: made.id, expectedHash: made.hash, ...json(ONE_LINE) },
            WRITTEN,
        );

        expect((await read(made.id)).item.body?.content).toBe(LAID_OUT);
    });

    it.each([
        ['that holds a variable with no quotes', { type: 'json', content: UNQUOTED }],
        ['of text', { type: 'text', content: ONE_LINE }],
        ['with lines of its own', { type: 'json', content: '{"a":1,\n"b":2}' }],
    ])('is left as it came when it is one %s', async (_what, body) => {
        const made = await request({ body });

        expect((await read(made.id)).item.body?.content).toBe(body.content);
    });

    it('is left as it came when the write says keepFormat, its schema still laid out', async () => {
        const made = await request({
            ...json(ONE_LINE),
            bodySchema: '{"type":"object"}',
            keepFormat: true,
        });
        const held = await read(made.id);

        expect(held.item.body?.content).toBe(ONE_LINE);

        await session.json(
            'update_request',
            { id: made.id, expectedHash: held.hash, ...json('[1,2]'), keepFormat: true },
            WRITTEN,
        );

        expect((await read(made.id)).item.body?.content).toBe('[1,2]');
    });
});

describe('the bodies of an example written in one line', () => {
    it('are kept laid out: what it answers and what it sends', async () => {
        const made = await request({
            examples: [{ name: 'Made', body: ONE_LINE, request: json(ONE_LINE) }],
        });
        const [example] = (await read(made.id)).item.examples ?? [];

        expect(example?.body).toBe(LAID_OUT);
        expect(example?.request?.body?.content).toBe(LAID_OUT);
    });

    it('are laid out by save_example, and left when the example is no JSON', async () => {
        const made = await request({});
        const saved = await session.json(
            'save_example',
            { id: made.id, expectedHash: made.hash, name: 'Made', body: ONE_LINE },
            WRITTEN,
        );

        await session.json(
            'save_example',
            {
                id: made.id,
                expectedHash: saved.hash,
                name: 'Plain',
                contentType: 'text/plain',
                body: ONE_LINE,
            },
            WRITTEN,
        );
        const examples = (await read(made.id)).item.examples ?? [];

        expect(examples.map(({ body }) => body)).toEqual([LAID_OUT, ONE_LINE]);
    });
});

describe('the variables of GraphQL written in one line', () => {
    it('are kept laid out, in a request', async () => {
        const made = await session.json(
            'create_graphql_request',
            {
                parent: 'payments/orders',
                name: 'Query',
                graphql: { query: 'query Q { a }', variables: ONE_LINE },
            },
            WRITTEN,
        );
        const held = await read(made.id);

        expect(held.item.graphql?.variables ?? '').toBe(LAID_OUT);
        expect(held.item.graphql?.query).toBe('query Q { a }');
    });
});

describe('the payload of a message written in one line', () => {
    it('is kept laid out when it is JSON, and by an update that says no type', async () => {
        const made = await session.json(
            'create_message',
            { parent: await events(), name: 'Join', payload: ONE_LINE },
            WRITTEN,
        );
        const held = await read(made.id);

        expect(held.item.payload).toBe(LAID_OUT);

        await session.json(
            'update_message',
            { id: made.id, expectedHash: held.hash, payload: '[1]' },
            WRITTEN,
        );

        expect((await read(made.id)).item.payload).toBe('[\n  1\n]');
    });

    it('is left as it came when the message is of text or the write says keepFormat', async () => {
        const parent = await events();
        const text = await session.json(
            'create_message',
            { parent, name: 'Text', payload: ONE_LINE, payloadType: 'text' },
            WRITTEN,
        );
        const signed = await session.json(
            'create_socketio_message',
            { parent, name: 'Signed', payload: ONE_LINE, keepFormat: true },
            WRITTEN,
        );

        await session.json(
            'update_message',
            { id: text.id, expectedHash: text.hash, payload: '[1]' },
            WRITTEN,
        );

        expect((await read(text.id)).item.payload).toBe('[1]');
        expect((await read(signed.id)).item.payload).toBe(ONE_LINE);
    });
});
