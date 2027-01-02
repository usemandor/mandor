import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { connectionFile } from '../../src/connection/connection-path.js';
import { editConnection } from '../../src/connection/edit-connection.js';
import { ChangedOnDiskError } from '../../src/disk/changed-on-disk-error.js';
import { contentHashOf } from '../../src/disk/content-hash.js';
import { createConnection, createWorkspace, writeRepoTree } from '../../src/index.js';

const WORKSPACE = 'eventos';
const ID = 'gateway';

let root: string;
let file: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-edit-connection-'));
    file = connectionFile(root, WORKSPACE, ID);

    await writeRepoTree(root, 'Mi repo');
    await createWorkspace(root, { id: WORKSPACE, name: 'Eventos', kind: 'async' });
    await createConnection(root, WORKSPACE, {
        id: ID,
        name: 'Gateway',
        url: 'ws://localhost:8080',
    });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('editing a connection that must not have changed since it was read', () => {
    it('applies the change and answers the connection with the hash of its new text', async () => {
        const edited = await editConnection(root, WORKSPACE, ID, {
            expectedHash: contentHashOf(await readFile(file, 'utf8')),
            changes: () => ({ url: 'wss://gateway.test' }),
        });

        expect(edited.value.url).toBe('wss://gateway.test');
        expect(edited.hash).toBe(contentHashOf(await readFile(file, 'utf8')));
    });

    it('writes nothing when another writer changed the file since', async () => {
        const read = await readFile(file, 'utf8');

        await writeFile(file, `${read}# la app guardó\n`);

        await expect(
            editConnection(root, WORKSPACE, ID, {
                expectedHash: contentHashOf(read),
                changes: () => ({ url: 'wss://gateway.test' }),
            }),
        ).rejects.toBeInstanceOf(ChangedOnDiskError);
        expect(await readFile(file, 'utf8')).toContain('ws://localhost:8080');
    });
});
