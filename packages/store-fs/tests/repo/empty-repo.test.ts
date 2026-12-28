import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { cookieJarFile } from '../../src/cookies/cookie-jar-path.js';
import { graphqlSchemaFile } from '../../src/graphql/graphql-schema-path.js';
import { writeGlobals } from '../../src/globals/write-globals.js';
import { historyDir } from '../../src/history/history-path.js';
import { globalsFile } from '../../src/repo/repo-path.js';
import { createWorkspace } from '../../src/workspace/create-workspace.js';
import { emptyRepo } from '../../src/repo/empty-repo.js';
import { writeRepoTree } from '../../src/repo/write-repo-tree.js';
import { loadRepo } from '../../src/repo/load-repo.js';

describe('emptying a repo', () => {
    let root: string;

    beforeEach(async () => {
        root = await mkdtemp(join(tmpdir(), 'mandor-store-'));
        await writeRepoTree(root, 'Demo');
        await createWorkspace(root, { id: 'events', name: 'Events', kind: 'async' });
        await createWorkspace(root, { id: 'orders', name: 'Orders', kind: 'async' });
    });

    afterEach(async () => {
        await rm(root, { force: true, recursive: true, maxRetries: 10 });
    });

    it('leaves the repo without workspaces and without their directories', async () => {
        await emptyRepo(root);

        const loaded = await loadRepo(root);

        expect(loaded.repo?.workspaces).toEqual([]);
        expect(loaded.workspaces).toEqual([]);
        expect(loaded.warnings).toEqual([]);
    });

    it('keeps the repo itself in place', async () => {
        await emptyRepo(root);

        const loaded = await loadRepo(root);

        expect(loaded.repo?.name).toBe('Demo');
    });

    /** A new workspace under an old name must not find the cookies and sends of the removed one. */
    it('takes with each workspace what .mandor kept of it', async () => {
        const kept = [
            cookieJarFile(root, 'events', 'production'),
            graphqlSchemaFile(root, 'events', 'a'.repeat(64)),
            join(historyDir(root, 'orders'), 'entry.json'),
        ];

        for (const file of kept) {
            await mkdir(dirname(file), { recursive: true });
            await writeFile(file, '{}', 'utf8');
        }

        await mkdir(join(root, 'workspaces', 'Made By Hand'));
        await emptyRepo(root);

        for (const file of kept) {
            await expect(access(file)).rejects.toThrow('ENOENT');
        }

        await expect(access(join(root, 'workspaces', 'Made By Hand'))).rejects.toThrow('ENOENT');
    });

    it('takes the global variables of the origin with it', async () => {
        await writeGlobals(root, {
            variables: [{ name: 'host', value: 'x', enabled: true, secret: false }],
        });

        await emptyRepo(root);

        await expect(access(globalsFile(root))).rejects.toThrow('ENOENT');
    });

    /** Git keeps no empty folder: an origin cloned with no workspaces has no `workspaces/`. */
    it('takes a repo without the folder of workspaces as already empty', async () => {
        await rm(join(root, 'workspaces'), { recursive: true, maxRetries: 10 });
        await emptyRepo(root);

        const loaded = await loadRepo(root);

        expect(loaded.repo?.workspaces).toEqual([]);
    });
});
