import { describe, expect, it } from 'vitest';

import { pinnedFirst } from '../../src/tree/pinned-first.js';

type Node = { path: string; children?: Node[] | undefined };

const TREE: Node[] = [
    { path: 'a' },
    { path: 'b', children: [{ path: 'b/one' }, { path: 'b/two' }] },
    { path: 'c' },
    { path: 'd' },
];

function paths(nodes: readonly Node[]): unknown[] {
    return nodes.map((node) =>
        node.children === undefined ? node.path : [node.path, paths(node.children)],
    );
}

describe('a tree drawn with its pins', () => {
    it('puts what is pinned on top of its own level, each group in the order it had', () => {
        const pinned = new Set(['d', 'b/two', 'c']);

        expect(paths(pinnedFirst(TREE, (node) => pinned.has(node.path)))).toEqual([
            'c',
            'd',
            'a',
            ['b', ['b/two', 'b/one']],
        ]);
    });

    it('is the very same list when nothing moves', () => {
        expect(pinnedFirst(TREE, (node) => node.path === 'a')).toBe(TREE);
        expect(pinnedFirst(TREE, () => false)).toBe(TREE);
    });
});
