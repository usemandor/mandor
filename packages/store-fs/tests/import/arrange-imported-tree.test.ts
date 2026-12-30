import { describe, expect, it } from 'vitest';

import { docsSpace } from '../../src/doc/docs-space.js';
import { arrangeImportedTree } from '../../src/import/arrange-imported-tree.js';
import { freshWorkspace, repo, titled, tree, WORKSPACE, write } from '../doc/docs-fixture.js';

freshWorkspace();

describe('ordering what an import added', () => {
    /** Somebody else may write a doc while the import runs: the document says nothing of it. */
    it('puts what the document does not name after what it does', async () => {
        await write('a.md', titled('A'));
        await write('b.md', titled('B'));

        await arrangeImportedTree(docsSpace(repo.root, WORKSPACE), new Set(), ['b.md']);

        expect(await tree()).toEqual(['B', 'A']);
    });
});
