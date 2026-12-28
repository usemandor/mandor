// `save_example` and `delete_example` on a collection or folder (`folder-responses.ts`): the
// responses every request below may get, written once.
import { readFile } from 'node:fs/promises';

import { initRepo } from '@mandor/git';
import type { FolderSettings } from '@mandor/schema';
import { orderFile, readFolderSettings } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const ID = 'payments/orders';
const SAVED = z.object({
    id: z.string(),
    hash: z.string(),
    name: z.string(),
    committed: z.boolean(),
    missingModels: z.array(z.object({ name: z.string(), at: z.string() })).optional(),
});
const READ = z.object({
    hash: z.string(),
    folder: z.object({ responses: z.array(z.record(z.string(), z.unknown())).optional() }),
});

const UNAUTHORIZED = {
    name: 'Unauthorized',
    status: '401',
    body: '{"error":"token"}',
    schema: '{"type":"object"}',
    headers: [['WWW-Authenticate', 'Bearer']],
};

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
    await seedOrders(fixture);
    await initRepo(fixture.root);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function onDisk(): Promise<FolderSettings> {
    return readFolderSettings(fixture.root, WORKSPACE, 'orders');
}

async function hashOf(id: string = ID): Promise<string> {
    return (await session.json('get_folder', { id }, READ)).hash;
}

async function save(args: Record<string, unknown>): Promise<z.infer<typeof SAVED>> {
    return session.json('save_example', { id: ID, expectedHash: await hashOf(), ...args }, SAVED);
}

describe('the responses an agent writes on a collection or folder', () => {
    it('writes one beside what the collection says, in a commit, and get_folder reads it', async () => {
        const saved = await save(UNAUTHORIZED);
        const { responses } = await onDisk();

        expect(saved).toMatchObject({ name: 'Unauthorized', committed: true });
        expect(saved.hash).toBe(await hashOf());
        expect(responses).toEqual([
            {
                name: 'Unauthorized',
                status: '401',
                contentType: 'application/json',
                body: '{\n  "error": "token"\n}',
                schema: '{\n  "type": "object"\n}',
                headers: [{ name: 'WWW-Authenticate', value: 'Bearer' }],
            },
        ]);
        expect((await onDisk()).name).toBe('Orders');
        expect((await session.json('get_folder', { id: ID }, READ)).folder.responses).toHaveLength(
            1,
        );
        expect(lastCommit(fixture.root)).toBe('update folder Orders');
    });

    it('changes only the fields sent of one, and takes it out whole', async () => {
        await save(UNAUTHORIZED);
        await save({ name: 'Unauthorized', body: 'no' });

        expect((await onDisk()).responses).toMatchObject([{ status: '401', body: 'no' }]);

        await session.json(
            'delete_example',
            { id: ID, expectedHash: await hashOf(), name: 'Unauthorized' },
            SAVED,
        );

        const file = await readFile(orderFile(fixture.root, WORKSPACE, 'orders'), 'utf8');

        expect(file).not.toContain('responses');
    });

    it('refuses a request of its own, a read that no longer holds and a name it lacks', async () => {
        const expectedHash = await hashOf();
        const refused = await session.refusal('save_example', {
            id: ID,
            expectedHash,
            name: 'x',
            request: {},
        });

        await save(UNAUTHORIZED);

        expect(refused).toContain('has no request');
        expect(
            await session.refusal('save_example', { id: ID, expectedHash, name: 'x' }),
        ).toContain('changed since');
        expect(
            await session.refusal('delete_example', {
                id: ID,
                expectedHash: await hashOf(),
                name: 'Nope',
            }),
        ).toContain('"Unauthorized"');
    });

    it('says what is wrong with the schema it saved', async () => {
        const saved = await save({ ...UNAUTHORIZED, schema: '{"$ref":"Failure"}' });

        expect(saved.missingModels).toEqual([
            { name: 'Failure', at: '/responses/Unauthorized/schema' },
        ]);
    });

    it('is of Request only', async () => {
        const { id, hash } = await session.json(
            'create_collection',
            { workspace: 'chat', name: 'Events' },
            z.object({ id: z.string(), hash: z.string() }),
        );

        expect(
            await session.refusal('save_example', { id, expectedHash: hash, name: 'x' }),
        ).toContain('Mandor Realtime');
    });
});
