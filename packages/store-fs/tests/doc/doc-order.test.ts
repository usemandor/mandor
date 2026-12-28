import { IdError } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    createDoc,
    createDocFolder,
    deleteDoc,
    moveDocNode,
    orderDocLevel,
    readDoc,
    retitleDoc,
    writeDoc,
} from '../../src/index.js';
import { saveDocOrder } from '../../src/doc/doc-order.js';
import {
    freshWorkspace,
    read,
    repo,
    tree,
    twoDocsAndAFolder,
    WORKSPACE,
    write,
} from './docs-fixture.js';

freshWorkspace();

describe('a doc inside a folder', () => {
    it('is read and written by its name alone, where it is', async () => {
        await twoDocsAndAFolder();
        await writeDoc(repo.root, WORKSPACE, 'uno.md', 'Cuerpo\n');

        expect(await readDoc(repo.root, WORKSPACE, 'uno.md')).toBe(
            '---\ntitle: Uno\n---\nCuerpo\n',
        );
        expect(await read('guias/uno.md')).toBe('---\ntitle: Uno\n---\nCuerpo\n');
    });

    it('refuses a name another folder already holds', async () => {
        await twoDocsAndAFolder();

        await expect(
            createDoc(repo.root, WORKSPACE, { name: 'uno.md', title: 'Otro' }),
        ).rejects.toThrow();
    });

    it('refuses a folder that climbs out of the docs', async () => {
        await expect(
            createDoc(repo.root, WORKSPACE, { name: 'x.md', title: 'X', folder: '../..' }),
        ).rejects.toThrow();
        await expect(
            createDocFolder(repo.root, WORKSPACE, '..', { id: 'a', name: 'A' }),
        ).rejects.toThrow(IdError);
    });

    it('goes to the end of a level somebody ordered', async () => {
        await twoDocsAndAFolder();
        await orderDocLevel(repo.root, WORKSPACE, '', ['zeta.md', 'guias', 'alfa.md']);
        await createDoc(repo.root, WORKSPACE, { name: 'beta.md', title: 'Beta' });

        expect(await tree()).toEqual(['Zeta', ['Guías', 'Uno'], 'Alfa', 'Beta']);
    });

    it('keeps its place when it takes another title', async () => {
        await twoDocsAndAFolder();
        await orderDocLevel(repo.root, WORKSPACE, '', ['zeta.md', 'guias', 'alfa.md']);
        await retitleDoc(repo.root, WORKSPACE, 'zeta.md', 'Ñandú');

        expect(await tree()).toEqual(['Ñandú', ['Guías', 'Uno'], 'Alfa']);
    });

    it('leaves its order when it is deleted', async () => {
        await twoDocsAndAFolder();
        await orderDocLevel(repo.root, WORKSPACE, '', ['zeta.md', 'guias', 'alfa.md']);
        await deleteDoc(repo.root, WORKSPACE, 'zeta.md');

        expect(await read('docs.yaml')).toBe('order:\n  - guias\n  - alfa.md\n');
    });

    it('leaves after what was asked for the rest, in the order it read', async () => {
        await twoDocsAndAFolder();
        await orderDocLevel(repo.root, WORKSPACE, '', ['zeta.md']);

        expect(await read('docs.yaml')).toBe('order:\n  - zeta.md\n  - alfa.md\n  - guias\n');
    });
});

describe('an order nobody can save', () => {
    it('costs the place of what moves and never the move', async () => {
        await twoDocsAndAFolder();
        await write('docs.yaml', 'order: [');

        await moveDocNode(repo.root, WORKSPACE, { from: 'zeta.md', parent: '', before: 'alfa.md' });

        expect(await read('docs.yaml')).toBe('order: [');
    });

    it('is no excuse for any other failure', async () => {
        const place = { root: repo.root, workspaceId: WORKSPACE, folder: '..' };

        await expect(saveDocOrder(place, [])).rejects.toThrow(IdError);
    });
});
