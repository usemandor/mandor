import { readFile, writeFile } from 'node:fs/promises';

import { parseRequestItem, type RequestItem } from '@mandor/schema';
import { contentHashOf, itemFile, readItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string(), committed: z.boolean() });

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request', seedOrders);

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

/** The request the app reads from the file of an id the tool answered. */
async function requestAt(id: string): Promise<RequestItem> {
    return parseRequestItem(
        await readItem(fixture.root, WORKSPACE, id.replace(`${WORKSPACE}/`, '')),
    );
}

async function fileOf(id: string): Promise<string> {
    return readFile(itemFile(fixture.root, WORKSPACE, id.replace(`${WORKSPACE}/`, '')), 'utf8');
}

describe('registering requests from an agent', () => {
    it('makes a request the app reads, and saves it in the history of the origin', async () => {
        const written = await session.json(
            'create_request',
            {
                parent: 'payments/orders',
                name: 'Refund',
                method: 'POST',
                url: '{{baseUrl}}/orders/:id/refund',
                pathParams: [{ key: 'id', value: '42' }],
                body: { type: 'json', content: '{"reason":"{{reason}}"}' },
                tags: ['smoke'],
            },
            WRITTEN,
        );

        expect(written.committed).toBe(true);
        expect(written.hash).toBe(contentHashOf(await fileOf(written.id)));
        expect(await requestAt(written.id)).toMatchObject({
            name: 'Refund',
            method: 'POST',
            pathParams: [{ key: 'id', value: '42', enabled: true }],
            body: { type: 'json', content: '{\n  "reason": "{{reason}}"\n}' },
        });
        expect(lastCommit(fixture.root)).toBe('create item Refund');
        expect((await session.call('list_items', { under: 'payments/orders' })).text).toContain(
            '"name":"Refund"',
        );
    });

    it('keeps the content type a field of a form names', async () => {
        const fields = [
            { key: 'data', value: '{}', kind: 'text', contentType: 'application/json' },
        ];
        const written = await session.json(
            'create_request',
            {
                parent: 'payments/orders',
                name: 'Upload',
                method: 'POST',
                body: { type: 'form', fields },
            },
            WRITTEN,
        );

        expect(await requestAt(written.id)).toMatchObject({ body: { type: 'form', fields } });
    });

    it('changes only the fields an update names, with the hash it read', async () => {
        const { hash } = await session.json(
            'get_item',
            { id: 'payments/orders/create' },
            WRITTEN.pick({ hash: true }),
        );
        const written = await session.json(
            'update_request',
            {
                id: 'payments/orders/create',
                expectedHash: hash,
                headers: [{ key: 'X-Trace', value: '1' }],
            },
            WRITTEN,
        );

        expect(await requestAt(written.id)).toMatchObject({
            name: 'Create',
            method: 'POST',
            url: '{{baseUrl}}/echo?step=create',
            headers: [{ key: 'X-Trace', value: '1', enabled: true }],
        });
        expect(written.hash).not.toBe(hash);
        expect(lastCommit(fixture.root)).toBe('update item Create');
    });

    it('keeps the auth the agent sends, and changes it on the next edit', async () => {
        const made = await session.json(
            'create_request',
            {
                parent: 'payments/orders',
                name: 'Guarded',
                auth: { type: 'bearer', token: '{{token}}' },
            },
            WRITTEN,
        );

        expect((await requestAt(made.id)).auth).toEqual({ type: 'bearer', token: '{{token}}' });

        await session.json(
            'update_request',
            { id: made.id, expectedHash: made.hash, auth: { type: 'none' } },
            WRITTEN,
        );

        expect((await requestAt(made.id)).auth).toEqual({ type: 'none' });
    });

    it('writes the schema of the body, laid out, and the settings the request keeps', async () => {
        const made = await session.json(
            'create_request',
            {
                parent: 'payments/orders',
                name: 'Strict',
                bodySchema: '{"type":"object"}',
                settings: { timeoutMs: 500, followRedirects: false },
            },
            WRITTEN,
        );

        expect(await requestAt(made.id)).toMatchObject({
            bodySchema: '{\n  "type": "object"\n}',
            settings: { timeoutMs: 500, followRedirects: false },
        });
    });

    it('takes away what an update sends as null, and keeps what it does not send', async () => {
        const made = await session.json(
            'create_request',
            {
                parent: 'payments/orders',
                name: 'Full',
                url: '{{baseUrl}}/a',
                description: 'What it is for.',
                auth: { type: 'none' },
                bodySchema: '{}',
                settings: { timeoutMs: 500 },
                scripts: { onResponse: { source: 'mandor.test("ok", () => {})' } },
            },
            WRITTEN,
        );

        await session.json(
            'update_request',
            {
                id: made.id,
                expectedHash: made.hash,
                description: null,
                auth: null,
                bodySchema: null,
                settings: null,
                scripts: null,
            },
            WRITTEN,
        );

        const text = await fileOf(made.id);

        expect(text).not.toMatch(/description|auth|bodySchema|timeoutMs|onResponse/u);
        expect((await requestAt(made.id)).url).toBe('{{baseUrl}}/a');
    });

    it('refuses a setting the app does not have, and writes nothing', async () => {
        const answer = await session.refusal('create_request', {
            parent: 'payments/orders',
            name: 'Typo',
            settings: { timeout: 1 },
        });

        expect(answer).toContain('timeout');
        expect((await session.call('list_items', { under: 'payments/orders' })).text).not.toContain(
            'Typo',
        );
    });

    /** The app saved between the read and the edit: its change stays, and the agent reads again. */
    it('writes nothing when the request changed since the agent read it', async () => {
        const { hash } = await session.json(
            'get_item',
            { id: 'payments/orders/create' },
            WRITTEN.pick({ hash: true }),
        );
        const file = itemFile(fixture.root, WORKSPACE, 'orders/create');

        await writeFile(file, (await readFile(file, 'utf8')).replace('step=create', 'step=app'));

        const answer = await session.call('update_request', {
            id: 'payments/orders/create',
            expectedHash: hash,
            url: 'https://agent.test',
        });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('changed since');
        expect(await readFile(file, 'utf8')).toContain('step=app');
    });

    it('refuses a request the app would not read, saying why, and writes nothing', async () => {
        const answer = await session.call('create_request', {
            parent: 'payments/orders',
            name: 'Bad',
            method: 'NOT A METHOD',
        });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('method');
        expect((await session.call('list_items', { workspace: 'Payments' })).text).not.toContain(
            'Bad',
        );
    });

    it('refuses to put a request where messages go, or under an item', async () => {
        const { id } = await session.json(
            'create_collection',
            { workspace: 'Chat', name: 'Events' },
            z.object({ id: z.string() }),
        );

        expect(await session.refusal('create_request', { parent: id, name: 'X' })).toContain(
            'holds messages',
        );
        expect(
            (await session.call('create_request', { parent: 'payments/orders/create', name: 'X' }))
                .text,
        ).toContain('no collection or folder');
    });

    it('refuses to turn an item of another kind into a request', async () => {
        await fixture.file('orders/note.yaml', 'kind: note\nname: Note\n');

        const { hash } = await session.json(
            'get_item',
            { id: 'payments/orders/note' },
            WRITTEN.pick({ hash: true }),
        );

        expect(
            await session.refusal('update_request', {
                id: 'payments/orders/note',
                expectedHash: hash,
                url: 'x',
            }),
        ).toContain('is a note, not a request');
    });
});
