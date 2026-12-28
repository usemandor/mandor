import { describe, expect, it } from 'vitest';

import { docNodeSchema, docPlace, docsOfTree, type DocNode } from '../../src/index.js';

const TREE: DocNode[] = [
    {
        kind: 'folder',
        path: 'guias',
        title: 'Guías',
        children: [{ kind: 'doc', path: 'guias/uno.md', name: 'uno.md', title: 'Uno' }],
    },
    { kind: 'doc', path: 'alfa.md', name: 'alfa.md', title: 'Alfa' },
];

describe('the tree of docs', () => {
    it('lists its docs depth first, each with the names of its folders', () => {
        expect(docsOfTree(TREE)).toEqual([
            { name: 'uno.md', title: 'Uno', folder: ['Guías'] },
            { name: 'alfa.md', title: 'Alfa', folder: [] },
        ]);
    });

    it('leaves out a file that repeats the name of another, which crosses marked', () => {
        const copy: DocNode = {
            kind: 'doc',
            path: 'otra/alfa.md',
            name: 'alfa.md',
            title: 'Copia',
            duplicate: true,
        };

        expect(docsOfTree([copy, ...TREE]).map(({ title }) => title)).toEqual(['Uno', 'Alfa']);
        expect(docNodeSchema.parse(copy)).toEqual(copy);
    });

    it('cuts a path in the folder it hangs from and its key there', () => {
        expect(docPlace('a/b/c.md')).toEqual({ parent: 'a/b', key: 'c.md' });
        expect(docPlace('guias')).toEqual({ parent: '', key: 'guias' });
    });

    it('crosses a process as it is', () => {
        expect(TREE.map((node) => docNodeSchema.parse(node))).toEqual(TREE);
    });
});
