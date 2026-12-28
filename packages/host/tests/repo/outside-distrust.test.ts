import { join } from 'node:path';

import { distrustListed } from '@mandor/store-fs';
import { describe, expect, it, vi } from 'vitest';

import { followOutsideChanges } from '../../src/repo/outside-changes.js';
import { runtimeOrigin, tempRepo } from './support/temp-repo.js';

vi.mock('@mandor/store-fs', { spy: true });

const repo = tempRepo();

describe('a batch of the watcher', () => {
    it('has every file it names read again by the next listing, both ends of a move', async () => {
        const root = repo.root();
        const { userDataDir, id } = runtimeOrigin(repo);

        await followOutsideChanges(
            root,
            [
                { kind: 'changed', path: 'workspaces/uno/collections/a/b.yaml' },
                { kind: 'moved', from: 'workspaces/uno/collections/a', to: 'workspaces/uno/x' },
            ],
            () => undefined,
            { userDataDir, repo: id },
        );

        expect(distrustListed).toHaveBeenCalledWith([
            join(root, 'workspaces/uno/collections/a/b.yaml'),
            join(root, 'workspaces/uno/collections/a'),
            join(root, 'workspaces/uno/x'),
        ]);
    });
});
