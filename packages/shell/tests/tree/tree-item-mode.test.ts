import { describe, expect, it } from 'vitest';

import { treeItemMode } from '../../src/tree/tree-item-mode.js';
import { treeNodeAt } from '../../src/tree/tree-paths.js';

import { TWO_FOLDERS, type Node } from './two-folders.js';

/** One row of the tree, read as the hitbox reads it: what it holds and whether it is folded. */
function modeOf(path: string, folded = false, nodes: Node[] = TWO_FOLDERS) {
    const node = treeNodeAt(nodes, path);

    if (node === null) {
        throw new Error(`No node at ${path}`);
    }

    return treeItemMode(nodes, node, folded);
}

describe('what a row is for the hitbox', () => {
    it('is expanded for an open folder with something in it, which has a first child under it', () => {
        expect(modeOf('guides')).toBe('expanded');
    });

    it('is a plain row for a folded folder that is not the last of its level', () => {
        expect(modeOf('guides', true)).toBe('standard');
    });

    it('is the last of its group for the leaf that ends a folder, where a drop can climb out', () => {
        expect(modeOf('guides/b.md')).toBe('last-in-group');
    });

    it('is a plain row for a leaf with a sibling after it', () => {
        expect(modeOf('guides/a.md')).toBe('standard');
    });

    it('is not expanded for an open folder with nothing in it', () => {
        const nodes: Node[] = [
            { path: 'empty', children: [] },
            { path: 'other', children: [] },
        ];

        expect(modeOf('empty', false, nodes)).toBe('standard');
        expect(modeOf('other', false, nodes)).toBe('last-in-group');
    });
});
