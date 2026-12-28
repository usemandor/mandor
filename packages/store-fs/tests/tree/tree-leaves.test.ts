import { describe, expect, it } from 'vitest';

import { leavesOfTree } from '../../src/tree/tree-leaves.js';

function leaf(name: string, duplicate?: true) {
    return { kind: 'model', path: name, name, title: name, ...(duplicate && { duplicate }) };
}

describe('the files of a tree', () => {
    it('come depth first with the titles of their folders, and no repeated one', () => {
        const nodes = [
            {
                kind: 'folder' as const,
                path: 'a',
                title: 'Sales',
                children: [leaf('Order'), leaf('Order', true)],
            },
            leaf('Line'),
        ];

        expect(leavesOfTree(nodes).map(({ leaf: found, folder }) => [found.name, folder])).toEqual([
            ['Order', ['Sales']],
            ['Line', []],
        ]);
    });
});
