import { IdError } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    createDocFolder,
    deleteDocFolder,
    NameTakenError,
    orderDocLevel,
    renameDocFolder,
} from '../../src/index.js';
import { freshWorkspace, read, repo, tree, twoDocsAndAFolder, WORKSPACE } from './docs-fixture.js';

freshWorkspace();

describe('a folder of docs', () => {
    /** create-doc-folder, rename-doc-folder and delete-doc-folder, on a real disk. */
    it('is made with its name and an id, and refuses an id already taken', async () => {
        await createDocFolder(repo.root, WORKSPACE, '', { id: 'guias', name: 'Guías' });

        expect(await read('guias/folder.yaml')).toBe('name: Guías\n');
        await expect(
            createDocFolder(repo.root, WORKSPACE, '', { id: 'guias', name: 'Otra' }),
        ).rejects.toThrow(NameTakenError);
    });

    it('takes another name without moving', async () => {
        await twoDocsAndAFolder();

        await renameDocFolder(repo.root, WORKSPACE, 'guias', 'Manual');

        expect(await tree()).toEqual(['Alfa', ['Manual', 'Uno'], 'Zeta']);
    });

    it('goes with what is inside, and leaves the order it was in', async () => {
        await twoDocsAndAFolder();
        await orderDocLevel(repo.root, WORKSPACE, '', ['zeta.md', 'guias', 'alfa.md']);

        await deleteDocFolder(repo.root, WORKSPACE, 'guias');

        expect(await tree()).toEqual(['Zeta', 'Alfa']);
        expect(await read('docs.yaml')).toBe('order:\n  - zeta.md\n  - alfa.md\n');
    });

    it('refuses to delete or to rename the docs themselves', async () => {
        await expect(deleteDocFolder(repo.root, WORKSPACE, '')).rejects.toThrow(IdError);
        await expect(renameDocFolder(repo.root, WORKSPACE, '', 'Otro')).rejects.toThrow(IdError);
    });
});
