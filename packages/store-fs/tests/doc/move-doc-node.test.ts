import { describe, expect, it } from 'vitest';

import { createDocFolder, moveDocNode, NameTakenError, readDoc } from '../../src/index.js';
import { FolderIntoItselfError } from '../../src/tree/folder-into-itself-error.js';
import {
    freshWorkspace,
    read,
    repo,
    titled,
    tree,
    twoDocsAndAFolder,
    WORKSPACE,
    write,
} from './docs-fixture.js';

freshWorkspace();

describe('moving a doc or a folder', () => {
    it('takes a doc into a folder without ordering a level nobody ordered', async () => {
        await twoDocsAndAFolder();

        const path = await moveDocNode(repo.root, WORKSPACE, { from: 'zeta.md', parent: 'guias' });

        expect(path).toBe('guias/zeta.md');
        expect(await tree()).toEqual(['Alfa', ['Guías', 'Uno', 'Zeta']]);
        await expect(read('docs.yaml')).rejects.toMatchObject({ code: 'ENOENT' });
    });

    it('writes the whole level the first time somebody places one by hand', async () => {
        await twoDocsAndAFolder();

        await moveDocNode(repo.root, WORKSPACE, { from: 'zeta.md', parent: '', before: 'alfa.md' });

        expect(await tree()).toEqual(['Zeta', 'Alfa', ['Guías', 'Uno']]);
        expect(await read('docs.yaml')).toBe('order:\n  - zeta.md\n  - alfa.md\n  - guias\n');
    });

    it('brings a doc out of a folder above the one it is dropped on', async () => {
        await twoDocsAndAFolder();

        await moveDocNode(repo.root, WORKSPACE, {
            from: 'guias/uno.md',
            parent: '',
            before: 'zeta.md',
        });

        expect(await tree()).toEqual(['Alfa', ['Guías'], 'Uno', 'Zeta']);
    });

    it('takes a folder with everything inside and keeps its name', async () => {
        await twoDocsAndAFolder();
        await createDocFolder(repo.root, WORKSPACE, '', { id: 'api', name: 'API' });

        const path = await moveDocNode(repo.root, WORKSPACE, { from: 'guias', parent: 'api' });

        expect(path).toBe('api/guias');
        expect(await tree()).toEqual(['Alfa', ['API', ['Guías', 'Uno']], 'Zeta']);
        expect(await readDoc(repo.root, WORKSPACE, 'uno.md')).toBe('---\ntitle: Uno\n---\n');
    });

    it('refuses to put a folder inside itself', async () => {
        await twoDocsAndAFolder();

        await expect(
            moveDocNode(repo.root, WORKSPACE, { from: 'guias', parent: 'guias' }),
        ).rejects.toThrow(FolderIntoItselfError);
    });

    it('refuses a folder that already holds something of that name', async () => {
        await twoDocsAndAFolder();
        await write('guias/zeta.md', titled('Otra'));

        await expect(
            moveDocNode(repo.root, WORKSPACE, { from: 'zeta.md', parent: 'guias' }),
        ).rejects.toThrow(NameTakenError);
        expect(await read('zeta.md')).toBe(titled('Zeta'));
        expect(await read('guias/zeta.md')).toBe(titled('Otra'));
    });
});
