import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { createWorkspace, standingCollections, writeRepoTree } from '@mandor/store-fs';
import { describe, expect, it, vi } from 'vitest';

import { batchJobs } from '../../src/import/import-batch.js';
import { landDocument } from '../../src/import/land-document.js';
import { answerDocument } from '../../src/import/serve-document-reads.js';
import { fixtureFormat } from '../interop/fixture-format.js';
import { tempRepo } from '../repo/support/temp-repo.js';
import { deskOf, documentText } from './support/landing.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const repo = tempRepo();

/** A collection somebody makes, by hand, where the document was about to add its own. */
function appear(): void {
    const folder = join(repo.root(), 'workspaces', 'shop', 'collections', 'api');

    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'collection.yaml'), 'name: Mine\n', 'utf8');
}

describe('a place taken while a document was put together', () => {
    it('is shared out again, and both collections stand', async () => {
        await writeRepoTree(repo.root(), 'Demo');
        await createWorkspace(repo.root(), { id: 'shop', name: 'Shop', kind: 'sync' });

        const desk = deskOf(repo.root());
        const [{ id } = { id: '' }] = await desk.add({ 'one.json': documentText('Orders') });
        const entry = desk.imports.tray.entry(id);
        const [[, job] = []] = batchJobs(
            entry === undefined ? [] : [{ entry, way: 'update' }],
            () => 'en',
        );
        let taken = false;

        if (entry === undefined || job === undefined) {
            throw new Error('nothing was added');
        }

        const result = await landDocument(entry, job, {
            stores: ['request'],
            folderSettings: [],
            userDataDir: join(repo.root(), '..', 'user-data'),
            kind: 'sync',
            logger: { log: vi.fn(), flush: () => Promise.resolve() },
            read: ({ source }) => answerDocument([fixtureFormat], { source, scope: 'collection' }),
            progress: () => {
                if (!taken) {
                    taken = true;
                    appear();
                }
            },
            owe: vi.fn(),
            changed: vi.fn(),
        });

        expect(result).toHaveProperty('landed.workspaceId', 'shop');
        await expect(standingCollections(repo.root(), 'shop')).resolves.toHaveLength(2);
    });
});
