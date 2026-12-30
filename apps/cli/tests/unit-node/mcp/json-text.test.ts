/** The fields that keep JSON as text, sent as the JSON itself: json-text and the tools using it. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.looseObject({ id: z.string(), hash: z.string() });
const READ = z.looseObject({ hash: z.string(), item: z.record(z.string(), z.unknown()) });
const COMPONENT = z.looseObject({ hash: z.string(), schema: z.string() });
const RESPONSE = z.looseObject({ body: z.string(), schema: z.string() });
const ANSWER = z.record(z.string(), z.unknown());

const SHAPE = { type: 'object', properties: { id: { type: 'string' } } };
const VALUE = { id: 'a1', tags: ['x'] };

/** The one-line text of each, which a write lays out. */
const LINE = { shape: JSON.stringify(SHAPE), value: JSON.stringify(VALUE) };

const committed = committedFixtures('both', seedOrders);

let fixture: CliFixture;
let session: McpSession;
let orders: string;
let events: string;

async function collection(workspace: string): Promise<string> {
    const made = { workspace, name: 'Json' };

    return (await session.json('create_collection', made, z.looseObject({ id: z.string() }))).id;
}

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
    orders = await collection('payments');
    events = await collection('Chat');
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

async function made(tool: string, fields: Record<string, unknown>) {
    const { id } = await session.json(tool, fields, WRITTEN);
    const { item } = await session.json('get_item', { id }, READ);

    return { ...item, name: '' };
}

/** A request with every field of it that keeps JSON, each made by `shape` and `value`. */
function request(name: string, shape: unknown, value: unknown) {
    return {
        parent: orders,
        name,
        method: 'POST',
        url: '/orders',
        query: [{ key: 'q', value: '1', schema: shape }],
        body: { type: 'json', content: value },
        bodySchema: shape,
        examples: [
            {
                name: 'Made',
                status: '201',
                body: value,
                schema: shape,
                headers: [{ name: 'Location', value: '/orders/a1', schema: shape }],
                request: { body: { type: 'json', content: value } },
            },
        ],
    };
}

describe('a field that keeps JSON as text', () => {
    it('takes the JSON itself in a request and its examples, kept as its line would be', async () => {
        const asText = await made('create_request', request('Text', LINE.shape, LINE.value));
        const asJson = await made('create_request', request('Json', SHAPE, VALUE));

        expect(asJson).toEqual(asText);
        expect(asJson).toHaveProperty('bodySchema', JSON.stringify(SHAPE, null, 2));
    });

    it('takes it in a model and in a shared response', async () => {
        const models = { workspace: 'payments', models: [{ name: 'Order', schema: SHAPE }] };

        await session.json('create_models', models, ANSWER);

        const target = { workspace: 'payments', name: 'Order' };
        const read = await session.json('get_model', target, COMPONENT);

        expect(read.schema).toBe(JSON.stringify(SHAPE, null, 2));

        const update = { ...target, expectedHash: read.hash, schema: { type: 'string' } };

        await session.json('update_model', update, ANSWER);

        expect((await session.json('get_model', target, COMPONENT)).schema).toBe(
            '{\n  "type": "string"\n}',
        );

        const response = { workspace: 'payments', name: 'Bad', body: [VALUE], schema: SHAPE };

        await session.json('save_response', response, ANSWER);

        const saved = await session.json(
            'get_response',
            { workspace: 'payments', name: 'Bad' },
            RESPONSE,
        );

        expect(saved.body).toBe(JSON.stringify([VALUE], null, 2));
        expect(saved.schema).toBe(JSON.stringify(SHAPE, null, 2));
    });

    it('takes it in a message, and in one that keeps its format', async () => {
        const fields = { parent: events, channel: 'room', schema: SHAPE, payload: VALUE };
        const laid = await made('create_message', { ...fields, name: 'Join' });
        const kept = await made('create_message', { ...fields, name: 'Kept', keepFormat: true });
        const emitted = await made('create_socketio_message', {
            parent: events,
            name: 'Emit',
            payload: VALUE,
        });

        for (const item of [laid, emitted]) {
            expect(item).toHaveProperty('payload', JSON.stringify(VALUE, null, 2));
        }

        expect(kept).toHaveProperty('payload', LINE.value);

        expect(laid).toHaveProperty('schema', JSON.stringify(SHAPE, null, 2));
    });

    it('refuses it for a body or a payload that is no JSON', async () => {
        const base = { parent: orders, name: 'Xml', url: '/x' };
        const example = { name: 'ok', contentType: 'text/xml', body: VALUE };
        const xmlBody = { ...base, body: { type: 'xml', content: VALUE } };
        const text = { parent: events, name: 'T', payloadType: 'text', payload: VALUE };

        expect(await session.refusal('create_request', xmlBody)).toContain(
            'body.content: Invalid input: expected string',
        );
        expect(await session.refusal('create_request', { ...base, examples: [example] })).toContain(
            'The body of a "text/xml" response is text: send it as a string.',
        );
        expect(await session.refusal('create_message', text)).toContain(
            'A "text" payload is text: send it as a string.',
        );
    });

    it('takes null as before, and says in tools/list that both forms go', async () => {
        const base = { parent: orders, name: 'Null', url: '/n', bodySchema: SHAPE };
        const { id, hash } = await session.json('create_request', base, WRITTEN);

        await session.json('update_request', { id, expectedHash: hash, bodySchema: null }, ANSWER);

        const { item } = await session.json('get_item', { id }, READ);
        const { tools } = await session.client.listTools();
        const tool = tools.find(({ name }) => name === 'create_request');

        expect(item).not.toHaveProperty('bodySchema');
        expect(JSON.stringify(tool?.inputSchema.properties?.['bodySchema'])).toContain(
            '{"type":["string","object","array"],"items":{}},{"type":"null"}',
        );
    });
});
