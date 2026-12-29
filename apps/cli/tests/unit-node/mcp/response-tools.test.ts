/**
 * The shared responses as an agent makes and changes them: response-tools, response-changes,
 * component-lookup, component-delete, shared-example, example-writes, response-callers and
 * assert-item-kind.
 */
import { readFile } from 'node:fs/promises';

import { initRepo } from '@mandor/git';
import { componentFile, createResponses, itemFile, readResponse } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.looseObject({ id: z.string(), name: z.string(), hash: z.string() });
const ITEM = z.looseObject({ hash: z.string() });
const ANSWER = z.record(z.string(), z.unknown());

const SHOP = `${WORKSPACE}/orders`;
const CREATE = `${SHOP}/create`;

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    session = await startMcpSession(fixture.appData);
    await initRepo(fixture.root);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function save(name: string, fields: Record<string, unknown> = {}) {
    return session.json('save_response', { workspace: WORKSPACE, name, ...fields }, WRITTEN);
}

function read(name: string) {
    return session.json('get_response', { workspace: WORKSPACE, name }, WRITTEN);
}

async function saveExample(args: Record<string, unknown>) {
    const { hash } = await session.json('get_item', { id: CREATE }, ITEM);
    const sent = { id: CREATE, expectedHash: hash, ...args };

    return session.json('save_example', sent, ANSWER);
}

function fileOf(path: string): Promise<string> {
    return readFile(itemFile(fixture.root, WORKSPACE, path), 'utf8');
}

function responseText(name: string): Promise<string> {
    const file = componentFile(fixture.root, WORKSPACE, { kind: 'response', name });

    return readFile(file, 'utf8');
}

describe('making a shared response', () => {
    it('writes it as an example and puts it on every request of a folder, in one commit', async () => {
        const made = await save('Unauthorized', {
            status: '401',
            body: '{"error":"no token"}',
            addTo: SHOP,
        });

        expect(made).toMatchObject({ added: 2, had: 0, committed: true });
        expect(made.id).toBe(`${WORKSPACE}/_models/Unauthorized.response.yaml`);
        expect(lastCommit(fixture.root)).toBe('create response Unauthorized');
        expect(await fileOf('orders/list')).toContain('examples:\n  - $ref: Unauthorized\n');
        expect(await responseText('Unauthorized')).toContain('status: "401"');
        expect((await readResponse(fixture.root, WORKSPACE, 'Unauthorized')).body).toContain('\n');
    });

    it('says how many requests already called it', async () => {
        await save('Unauthorized', { status: '401', addTo: CREATE });

        const again = await save('Unauthorized', { addTo: SHOP });

        expect(again).toMatchObject({ added: 1, had: 1 });
        expect(lastCommit(fixture.root)).toBe('update response Unauthorized');
    });

    it('says what is wrong with it, and saves it all the same', async () => {
        const made = await save('Problem', { schema: '{"$ref":"Missing"}', body: '{}' });

        expect(made['missingModels']).toMatchObject([{ name: 'Missing' }]);
    });
});

describe('a shared response that is there', () => {
    it('changes only what is sent, and is renamed in every request that calls it', async () => {
        const made = await save('NotFound', { status: '404', body: '{}', addTo: SHOP });
        const changed = await save('NotFound', {
            expectedHash: made.hash,
            newName: 'Missing',
            responseDescription: 'Nothing there.',
        });

        expect(changed).toMatchObject({ name: 'Missing', renamed: 2 });
        expect(await fileOf('orders/create')).toContain('$ref: Missing');
        expect(await read('Missing')).toMatchObject({
            status: '404',
            body: '{}',
            responseDescription: 'Nothing there.',
            usedByCount: 2,
        });
        expect(lastCommit(fixture.root)).toBe('rename response Missing');
    });

    it('is not changed without the read it was made from', async () => {
        await save('NotFound', { status: '404' });

        await expect(
            session.refusal('save_response', {
                workspace: WORKSPACE,
                name: 'NotFound',
                status: '410',
            }),
        ).resolves.toContain('expectedHash');
        await expect(
            session.refusal('save_response', {
                workspace: WORKSPACE,
                name: 'Gone',
                newName: 'Other',
            }),
        ).resolves.toContain('There is no shared response named "Gone"');
    });

    it('is deleted used or not, and says who called it', async () => {
        const made = await save('NotFound', { status: '404', addTo: SHOP });
        const deleted = await session.json(
            'delete_response',
            { workspace: WORKSPACE, name: 'NotFound', expectedHash: made.hash },
            ANSWER,
        );

        expect(deleted).toMatchObject({ deleted: 'NotFound', usedByCount: 2 });
        expect(await fileOf('orders/create')).toContain('$ref: NotFound');
        expect(lastCommit(fixture.root)).toBe('delete response NotFound');
    });

    it('is of a workspace of Request alone', async () => {
        await expect(
            session.refusal('save_response', { workspace: 'chat', name: 'NotFound' }),
        ).resolves.toContain('Mandor Realtime');
    });
});

describe('an example that becomes shared', () => {
    it('is made into the shared response of that name, and goes back to its own', async () => {
        await saveExample({ name: 'Rejected', status: '422', body: '{}' });

        const shared = await saveExample({ name: 'Rejected', shared: 'Invalid' });

        expect(shared['name']).toBe('Invalid');
        expect(lastCommit(fixture.root)).toBe('update item Create');
        expect(await fileOf('orders/create')).toContain('examples:\n  - $ref: Invalid\n');
        expect(await read('Invalid')).toMatchObject({ status: '422', body: '{}' });

        const own = await saveExample({ name: 'Invalid', shared: false });
        const file = await fileOf('orders/create');

        expect(own['name']).toBe('Invalid');
        expect(file).toContain('name: Invalid');
        expect(file).not.toContain('$ref');
    });

    it('is not changed from the request', async () => {
        await save('NotFound', { status: '404' });
        await saveExample({ name: 'NotFound', shared: 'NotFound' });

        const { hash } = await session.json('get_item', { id: CREATE }, ITEM);
        const sent = { id: CREATE, expectedHash: hash, name: 'NotFound', status: '410' };

        await expect(session.refusal('save_example', sent)).resolves.toContain('save_response');
    });

    it('is called by a new request beside its own examples', async () => {
        await save('NotFound', { status: '404' });

        const { hash } = await session.json('get_item', { id: CREATE }, ITEM);

        await session.json(
            'update_request',
            {
                id: CREATE,
                expectedHash: hash,
                examples: [{ name: 'Created' }, { name: 'NotFound', shared: 'NotFound' }],
            },
            ITEM,
        );

        expect(await fileOf('orders/create')).toContain('  - $ref: NotFound\n');
    });
});

describe('a request that calls a shared response nobody has', () => {
    it('is told which name it resembles when the request is written again', async () => {
        await createResponses(fixture.root, WORKSPACE, [{ name: 'NotFound', status: '404' }]);
        await fixture.file(
            'orders/refund.yaml',
            'kind: request\nname: Refund\nmethod: GET\nurl: /refunds\nexamples:\n  - $ref: NotFoun\n',
        );

        const id = `${WORKSPACE}/orders/refund`;
        const { hash } = await session.json('get_item', { id }, WRITTEN.pick({ hash: true }));
        const written = await session.json(
            'update_request',
            { id, expectedHash: hash, url: '{{baseUrl}}/refunds' },
            ANSWER,
        );

        expect(written['missingResponses']).toEqual([
            { at: '/examples/NotFoun', name: 'NotFoun', similar: 'NotFound' },
        ]);
    });
});
