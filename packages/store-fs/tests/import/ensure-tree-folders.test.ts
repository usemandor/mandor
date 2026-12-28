import { describe, expect, it } from 'vitest';

import { docsSpace } from '../../src/doc/docs-space.js';
import { ensureTreeFolders } from '../../src/import/ensure-tree-folders.js';
import { readDocTree } from '../../src/index.js';
import { freshWorkspace, repo, tree, WORKSPACE } from '../doc/docs-fixture.js';

freshWorkspace();

describe('making the folders an import names (ensure-tree-folders)', () => {
    it('answers the top for no title and makes nothing', async () => {
        await expect(ensureTreeFolders(docsSpace(repo.root, WORKSPACE), [], [])).resolves.toBe('');
        expect(await tree()).toEqual([]);
    });

    it('makes the ones that lack, outermost first, and takes them the next time', async () => {
        const space = docsSpace(repo.root, WORKSPACE);
        const nodes = await readDocTree(repo.root, WORKSPACE);
        const made = await ensureTreeFolders(space, nodes, ['Guides', 'Setup']);

        expect(made.split('/')).toHaveLength(2);
        await expect(ensureTreeFolders(space, nodes, ['Guides', 'Setup'])).resolves.toBe(made);
        expect(await tree()).toEqual([['Guides', ['Setup']]]);
    });
});
