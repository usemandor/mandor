import { readFile } from 'node:fs/promises';

import {
    parseRequestItem,
    REQUEST_ITEM_KIND,
    type RequestItem,
    requestItemBody,
    requestItemSchema,
} from '@mandor/schema';
import { contentHashOf, itemFile, readItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    createItem,
    createOfKind,
    updateItem,
    updateOfKind,
    type WrittenKind,
} from '../../../src/mcp/item-writes.js';
import type { McpContext } from '../../../src/mcp/mcp-context.js';
import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { NOTHING } from '../support/mcp-session.js';
import { testIo } from '../support/test-io.js';

let fixture: CliFixture;
let context: McpContext;

beforeEach(async () => {
    fixture = await startCliFixture();
    context = {
        io: testIo(['mcp'], { appData: fixture.appData }).io,
        repos: [],
        origin: null,
        app: null,
        allow: NOTHING,
        ended: new AbortController().signal,
    };
    await seedOrders(fixture);
});

afterEach(async () => {
    await fixture.stop();
});

const NOTE = { kind: 'note', name: 'Note', tags: [], body: {} };

const REQUEST: WrittenKind<RequestItem> = {
    app: 'request',
    kind: REQUEST_ITEM_KIND,
    schema: requestItemSchema,
    parse: parseRequestItem,
    bodyOf: requestItemBody,
};

async function hashOf(path: string): Promise<string> {
    return contentHashOf(await readFile(itemFile(fixture.root, WORKSPACE, path), 'utf8'));
}

describe('writing the items of a collection', () => {
    /** The hash answered is the one the next edit hands back: the file as it was written. */
    it('makes an item under a folder and answers its id and the hash of its file', async () => {
        const made = await createItem(context, {
            app: 'request',
            parent: 'payments/orders',
            item: { ...NOTE, kind: 'request', name: 'Refund', body: { method: 'POST' } },
        });
        const path = made.id.replace(`${WORKSPACE}/`, '');

        expect(made.hash).toBe(
            contentHashOf(await readFile(itemFile(fixture.root, WORKSPACE, path), 'utf8')),
        );
        expect(await readItem(fixture.root, WORKSPACE, path)).toMatchObject({ name: 'Refund' });
    });

    it('edits an item from the hash of what was read', async () => {
        const file = itemFile(fixture.root, WORKSPACE, 'orders/list');
        const edited = await updateItem(context, {
            app: 'request',
            id: 'payments/orders/list',
            expectedHash: contentHashOf(await readFile(file, 'utf8')),
            change: (item) => ({ ...item, name: 'All' }),
        });

        expect(edited).toMatchObject({ id: 'payments/orders/list', name: 'All' });
        expect(edited.hash).toBe(contentHashOf(await readFile(file, 'utf8')));
    });

    it('makes an item of a kind from what was sent, and refuses what its schema refuses', async () => {
        const made = await createOfKind(context, REQUEST, {
            parent: 'payments/orders',
            name: 'Refund',
            method: 'POST',
            tags: ['money'],
        });

        await expect(
            createOfKind(context, REQUEST, { parent: 'payments/orders', name: 'Bad', method: 42 }),
        ).rejects.toThrow('The request is not valid');
        expect(
            await readItem(fixture.root, WORKSPACE, made.id.replace('payments/', '')),
        ).toMatchObject({
            kind: 'request',
            name: 'Refund',
            tags: ['money'],
            body: { method: 'POST' },
        });
    });

    /** What the agent did not send stays as the item has it: its url, its name, its tags. */
    it('changes only what was sent, over what the item holds now', async () => {
        await updateOfKind(context, REQUEST, {
            id: 'payments/orders/list',
            expectedHash: await hashOf('orders/list'),
            method: 'DELETE',
        });

        expect(await readItem(fixture.root, WORKSPACE, 'orders/list')).toMatchObject({
            name: 'List',
            body: { method: 'DELETE', url: '{{baseUrl}}/echo?step=list' },
        });
    });

    it('never turns an item of another kind into the kind it writes', async () => {
        await fixture.file('orders/note.yaml', 'kind: note\nname: Note\n');

        const update = updateOfKind(context, REQUEST, {
            id: 'payments/orders/note',
            expectedHash: await hashOf('orders/note'),
            url: 'x',
        });

        await expect(update).rejects.toThrow('"payments/orders/note" is a note, not a request.');
    });

    /** An old file keeps GraphQL as a body of a request; every reader takes it for what it is now. */
    it('reads a request an old file saved with a GraphQL body as the GraphQL request it is', async () => {
        const old = [
            'kind: request',
            'name: Hero',
            'url: http://api.test/graphql',
            'method: POST',
            'body:',
            '  type: graphql',
            "  query: '{ hero }'",
            '',
        ].join('\n');

        await fixture.file('orders/hero.yaml', old);

        const update = updateOfKind(context, REQUEST, {
            id: 'payments/orders/hero',
            expectedHash: await hashOf('orders/hero'),
            url: 'x',
        });

        await expect(update).rejects.toThrow('"payments/orders/hero" is a graphql, not a request.');
    });
});
