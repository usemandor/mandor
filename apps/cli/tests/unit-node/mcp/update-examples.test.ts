// The examples `update_request` and `update_graphql_request` take, from `request-tools.ts`,
// `graphql-request-tools.ts` and `item-writes.ts`.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

import { parseSendableItem, type SendableItem } from '@mandor/schema';
import { itemFile, readItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string(), committed: z.boolean() });

type Written = z.infer<typeof WRITTEN>;

/** A list of examples as an agent sends it, its schema in one line. */
const EXAMPLES = [
    { name: 'Made', status: '201', body: '{"id":"1"}', schema: '{"type":"object"}' },
    { name: 'Refused', status: '422', headers: [['Retry-After', '1']] },
];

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

function pathOf(id: string): string {
    return id.replace(`${WORKSPACE}/`, '');
}

async function itemAt(id: string): Promise<SendableItem> {
    return parseSendableItem(await readItem(fixture.root, WORKSPACE, pathOf(id)));
}

async function fileOf(id: string): Promise<string> {
    return readFile(itemFile(fixture.root, WORKSPACE, pathOf(id)), 'utf8');
}

function commits(): string {
    return execFileSync('git', ['rev-list', '--count', 'HEAD'], {
        cwd: fixture.root,
        encoding: 'utf8',
    }).trim();
}

function made(tool = 'create_request'): Promise<Written> {
    const fields = {
        parent: 'payments/orders',
        name: 'Refund',
        examples: [{ name: 'Old', status: '200' }],
    };

    return session.json(tool, fields, WRITTEN);
}

function updated(
    { id, hash }: Written,
    fields: Record<string, unknown>,
    tool = 'update_request',
): Promise<Written> {
    return session.json(tool, { id, expectedHash: hash, ...fields }, WRITTEN);
}

describe('writing the examples of a request again', () => {
    it('replaces the whole list, each schema laid out', async () => {
        const written = await updated(await made(), { examples: EXAMPLES });
        const { examples } = await itemAt(written.id);

        expect(examples.map(({ name }) => name)).toEqual(['Made', 'Refused']);
        expect(examples[0]).toMatchObject({ status: '201', schema: '{\n  "type": "object"\n}' });
        expect(examples[1]).toMatchObject({ headers: [{ name: 'Retry-After', value: '1' }] });
    });

    it('leaves the file as it was, and no commit, when the same list is written again', async () => {
        const first = await updated(await made(), { examples: EXAMPLES });
        const text = await fileOf(first.id);
        const before = commits();

        const second = await updated(first, { examples: EXAMPLES });

        expect(second.committed).toBe(false);
        expect(second.hash).toBe(first.hash);
        expect(await fileOf(second.id)).toBe(text);
        expect(commits()).toBe(before);
    });

    it('takes them all away with an empty list, and keeps them when none is sent', async () => {
        const kept = await updated(await made(), { url: 'https://api.test' });

        expect((await itemAt(kept.id)).examples).toHaveLength(1);

        const emptied = await updated(kept, { examples: [] });

        expect(await fileOf(emptied.id)).not.toContain('examples');
    });

    it('lays out no schema it was not sent', async () => {
        await fixture.file(
            'orders/hand.yaml',
            'kind: request\nname: Hand\nbodySchema: \'{"type":"object"}\'\n',
        );
        const read = await session.json(
            'get_item',
            { id: 'payments/orders/hand' },
            WRITTEN.pick({ hash: true }),
        );

        await updated(
            { id: 'payments/orders/hand', committed: true, ...read },
            { examples: EXAMPLES },
        );

        expect(await fileOf('payments/orders/hand')).toContain(`bodySchema: '{"type":"object"}'`);
    });

    /** A file of an old version kept a schema by status, which would come back on the next read. */
    it('takes the schemas an old file kept apart with the examples it replaces', async () => {
        await fixture.file(
            'orders/aged.yaml',
            'kind: request\nname: Aged\nresponseSchemas:\n  "200": "{}"\n',
        );
        const read = await session.json(
            'get_item',
            { id: 'payments/orders/aged' },
            WRITTEN.pick({ hash: true }),
        );

        await updated(
            { id: 'payments/orders/aged', committed: true, ...read },
            { examples: [{ name: 'New' }] },
        );

        expect(await fileOf('payments/orders/aged')).not.toContain('responseSchemas');
        expect((await itemAt('payments/orders/aged')).examples).toEqual([
            { name: 'New', status: '200', contentType: 'application/json', body: '' },
        ]);
    });

    it('refuses two examples of one name, and writes nothing', async () => {
        const first = await made();
        const text = await fileOf(first.id);

        const answer = await session.refusal('update_request', {
            id: first.id,
            expectedHash: first.hash,
            examples: [{ name: 'Same' }, { name: 'Same' }],
        });

        expect(answer).toContain('already has an example named "Same"');
        expect(await fileOf(first.id)).toBe(text);
    });

    it('takes them for a GraphQL request too, which changes no body', async () => {
        const first = await made('create_graphql_request');
        const written = await updated(first, { examples: EXAMPLES }, 'update_graphql_request');

        expect((await itemAt(written.id)).examples.map(({ name }) => name)).toEqual([
            'Made',
            'Refused',
        ]);
        expect(
            await session.refusal('update_graphql_request', {
                id: written.id,
                expectedHash: written.hash,
                examples: [{ name: 'Typed', request: { body: { type: 'none' } } }],
            }),
        ).toContain('has no body');
    });
});
