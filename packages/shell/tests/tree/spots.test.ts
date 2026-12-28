import type { Instruction } from '@atlaskit/pragmatic-drag-and-drop-hitbox/tree-item';
import { describe, expect, it } from 'vitest';

import { spotOfDrop } from '../../src/tree/spot-of-drop.js';
import { spotOfKey, type KeyStep } from '../../src/tree/spot-of-key.js';
import { cutPath, isWithin, siblingsIn, treeNodeAt } from '../../src/tree/tree-paths.js';
import { keyAfter, spotHolds } from '../../src/tree/tree-spot.js';

import { TWO_FOLDERS } from './two-folders.js';

function over(type: Instruction['type'], currentLevel: number): Instruction {
    return { type, currentLevel, indentPerLevel: 12 } as Instruction;
}

/** A tree with no rule of its own: anything goes anywhere but into itself. */
function drop(dragged: string, target: string, instruction: Instruction) {
    const from = treeNodeAt(TWO_FOLDERS, dragged);
    const onto = treeNodeAt(TWO_FOLDERS, target);

    if (from === null || onto === null) {
        return undefined;
    }

    return spotOfDrop({ nodes: TWO_FOLDERS, dragged: [from], target: onto }, instruction);
}

function step(path: string, keyStep: KeyStep) {
    return spotOfKey({ nodes: TWO_FOLDERS, path, step: keyStep });
}

describe('the paths of a tree', () => {
    it('cuts a path in its folder and its key', () => {
        expect(cutPath('guides/a.md')).toEqual({ parent: 'guides', key: 'a.md' });
        expect(cutPath('readme.md')).toEqual({ parent: '', key: 'readme.md' });
    });

    it('tells what hangs from a folder apart from what only starts like it', () => {
        expect(isWithin('guides/a.md', 'guides')).toBe(true);
        expect(isWithin('guides-old', 'guides')).toBe(false);
    });

    it('reads the siblings of a folder, of the top, and none of a leaf', () => {
        expect(siblingsIn(TWO_FOLDERS, '')).toBe(TWO_FOLDERS);
        expect(siblingsIn(TWO_FOLDERS, 'api')).toHaveLength(2);
        expect(siblingsIn(TWO_FOLDERS, 'readme.md')).toEqual([]);
    });

    it('names what follows a sibling, and nothing after the last', () => {
        expect(keyAfter(TWO_FOLDERS, 'guides')).toBe('api');
        expect(keyAfter(TWO_FOLDERS, 'readme.md')).toBeNull();
    });

    it('holds a spot inside a folder or anywhere under it, never the top', () => {
        expect(spotHolds({ parent: 'guides', before: null }, 'guides')).toBe(true);
        expect(spotHolds({ parent: '', before: null }, 'guides')).toBe(false);
    });
});

describe('where a drop leaves a node', () => {
    it('takes a leaf to the top or into a folder, with no rule to stop it', () => {
        expect(drop('guides/a.md', 'readme.md', over('reorder-above', 1))).toEqual({
            parent: '',
            before: 'readme.md',
        });
        expect(drop('readme.md', 'api', over('make-child', 1))).toEqual({
            parent: 'api',
            before: null,
        });
    });

    it('takes no folder into itself, and nothing inside a leaf', () => {
        expect(drop('guides', 'guides/a.md', over('reorder-above', 2))).toBeNull();
        expect(drop('api/c.md', 'readme.md', over('make-child', 1))).toBeNull();
    });
});

describe('where a key leaves a node', () => {
    it('walks it up, down, into the folder over it and out again', () => {
        expect(step('readme.md', 'up')).toEqual({ parent: '', before: 'api' });
        expect(step('guides', 'down')).toEqual({ parent: '', before: 'readme.md' });
        expect(step('readme.md', 'in')).toEqual({ parent: 'api', before: null });
        expect(step('api/c.md', 'out')).toEqual({ parent: '', before: 'readme.md' });
    });

    it('goes nowhere past the first of its siblings', () => {
        expect(step('guides', 'up')).toBeNull();
    });
});
