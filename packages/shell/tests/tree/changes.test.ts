import { describe, expect, it } from 'vitest';

import { applyChange, type TreeWords } from '../../src/tree/apply-change.js';
import { drawnChanges } from '../../src/tree/drawn-changes.js';
import {
    buildsOn,
    changedPaths,
    leftPath,
    madePath,
    rewrittenPath,
    type TreeChange,
} from '../../src/tree/tree-change.js';
import { treeNodeAt } from '../../src/tree/tree-paths.js';

import { TWO_FOLDERS, type Node } from './two-folders.js';

type Named = Node & { title?: string };

const WORDS: TreeWords<Named> = {
    named: (node, title) => (node.title === title ? node : { ...node, title }),
};

const MOVE: TreeChange<Named> = {
    kind: 'place',
    from: 'guides',
    to: 'api/guides',
    parent: 'api',
    before: 'd.md',
};

function applied(change: TreeChange<Named>): Named[] {
    return applyChange<Named, typeof change.kind>(TWO_FOLDERS, change, WORDS);
}

describe('a change of a tree, drawn before the disk has it', () => {
    it('carries a folder and all it holds to its new path', () => {
        const nodes = applied(MOVE);

        expect(treeNodeAt(nodes, 'api/guides/a.md')).not.toBeNull();
        expect(treeNodeAt(nodes, 'api')?.children?.map(({ path }) => path)).toEqual([
            'api/c.md',
            'api/guides',
            'api/d.md',
        ]);
    });

    it('adds once, renames and removes, and leaves the rest the same objects', () => {
        const added = applied({ kind: 'add', parent: 'api', node: { path: 'api/e.md' } });

        expect(added[0]).toBe(TWO_FOLDERS[0]);
        expect(treeNodeAt(added, 'api')?.children).toHaveLength(3);
        expect(applied({ kind: 'add', parent: '', node: { path: 'readme.md' } })).toBe(TWO_FOLDERS);
        expect(
            treeNodeAt(applied({ kind: 'rename', path: 'readme.md', name: 'Leeme' }), 'readme.md'),
        ).toMatchObject({ title: 'Leeme' });
        expect(applied({ kind: 'remove', path: 'guides' })).toHaveLength(2);
    });

    it('says what a move reads again, makes and leaves behind', () => {
        expect(changedPaths(MOVE)).toEqual(['guides', 'api/guides']);
        expect(madePath(MOVE)).toBe('api/guides');
        expect(leftPath(MOVE)).toBe('guides');
        expect(rewrittenPath({ kind: 'rename', path: 'api', name: 'API' })).toBe('api');
        expect(buildsOn({ kind: 'remove', path: 'api/guides' }, MOVE)).toBe(true);
    });

    it('draws only the changes of the workspace on screen', () => {
        const pending = [
            { workspaceId: 'one', change: 1 },
            { workspaceId: 'two', change: 10 },
        ];

        expect(drawnChanges(0, 'one', pending, (tree, change) => tree + change)).toBe(1);
    });
});
