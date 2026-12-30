import { describe, expect, it } from 'vitest';

import {
    createDoc,
    createDocFolder,
    createModel,
    createModelFolder,
    readModelTree,
} from '../../src/index.js';
import { freshWorkspace, read, repo, tree, WORKSPACE, write, titled } from './docs-fixture.js';

freshWorkspace();

describe('what is made in a level', () => {
    it('keeps docs and folders in the order they were made, not by title', async () => {
        await createDoc(repo.root, WORKSPACE, { name: 'z.md', title: 'Zeta' });
        await createDocFolder(repo.root, WORKSPACE, '', { id: 'guias', name: 'Guías' });
        await createDoc(repo.root, WORKSPACE, { name: 'a.md', title: 'Alfa' });

        expect(await tree()).toEqual(['Zeta', ['Guías'], 'Alfa']);
    });

    it('goes after what was already there by title', async () => {
        await write('b.md', titled('Beta'));
        await write('a.md', titled('Alfa'));
        await createDoc(repo.root, WORKSPACE, { name: 'x.md', title: 'Aaa' });

        expect(await read('docs.yaml')).toBe('order:\n  - a.md\n  - b.md\n  - x.md\n');
    });

    it('keeps models and their folders in the order they were made', async () => {
        await createModel(repo.root, WORKSPACE, { name: 'Zeta' });
        await createModelFolder(repo.root, WORKSPACE, '', { id: 'sales', name: 'Sales' });
        await createModel(repo.root, WORKSPACE, { name: 'Alfa' });

        const made = await readModelTree(repo.root, WORKSPACE);

        expect(made.map(({ title }) => title)).toEqual(['Zeta', 'Sales', 'Alfa']);
    });
});
