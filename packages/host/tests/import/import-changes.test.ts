import { describe, expect, it, vi } from 'vitest';

import { createImportChanges } from '../../src/import/import-changes.js';

describe('what the window is told of the documents that landed', () => {
    it('tells the entities of those that landed close together, each once', async () => {
        const told: unknown[] = [];
        const changed = createImportChanges((root, changes) => told.push([root, changes]), 5);

        changed('here', [
            'workspaces/shop/collections/collections.yaml',
            'workspaces/shop/collections/api',
        ]);
        changed('here', [
            'workspaces/shop/collections/collections.yaml',
            'mandor.yaml',
            'somebody.txt',
        ]);

        await vi.waitFor(() => {
            expect(told).toHaveLength(1);
        });
        expect(told[0]).toEqual([
            'here',
            [
                { area: 'collections', workspaceId: 'shop', path: '' },
                { area: 'collections', workspaceId: 'shop', path: 'api' },
                { area: 'repo' },
            ],
        ]);
    });
});
