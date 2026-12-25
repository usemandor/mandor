import { describe, expect, it } from 'vitest';

import { mergeCases } from '../../src/sync/merge-cases.js';

const ITEM = 'workspaces/pagos/collections/c1/a.yaml';
const MOVED = 'workspaces/pagos/collections/c1/f/a.yaml';

function held(path: string, id: string): Map<string, string> {
    return new Map([[path, id]]);
}

function stays(path: string): string {
    return path;
}

describe('which files of a merge are decided by it (merge-cases)', () => {
    it('leaves to git what only one side changed where it is', () => {
        const trees = { base: held(ITEM, '1'), ours: held(ITEM, '2'), theirs: held(ITEM, '1') };

        expect(mergeCases(trees, stays, [])).toEqual([]);
    });

    it('takes a file of the work both sides wrote, clash or not', () => {
        const trees = { base: held(ITEM, '1'), ours: held(ITEM, '2'), theirs: held(ITEM, '3') };

        expect(mergeCases(trees, stays, [])).toHaveLength(1);
    });

    it('leaves to git a file that is no work, and what both wrote alike', () => {
        const other = 'workspaces/pagos/notes.bin';
        const trees = { base: held(other, '1'), ours: held(other, '2'), theirs: held(other, '3') };
        const alike = { base: held(ITEM, '1'), ours: held(ITEM, '2'), theirs: held(ITEM, '2') };

        expect(mergeCases(trees, stays, [])).toEqual([]);
        expect(mergeCases(alike, stays, [])).toEqual([]);
    });

    it('takes what git marked as a clash', () => {
        const trees = { base: held(ITEM, '1'), ours: held(ITEM, '2'), theirs: held(ITEM, '3') };

        expect(mergeCases(trees, stays, [ITEM])).toHaveLength(1);
    });

    it('takes what one side changed where the file no longer goes', () => {
        const trees = { base: held(ITEM, '1'), ours: held(MOVED, '1'), theirs: held(ITEM, '2') };

        expect(mergeCases(trees, () => MOVED, [])).toEqual([
            {
                path: MOVED,
                base: { path: ITEM, id: '1' },
                ours: { path: MOVED, id: '1' },
                theirs: { path: ITEM, id: '2' },
            },
        ]);
    });

    it('keeps a second file of one side at its own path', () => {
        const ours = new Map([
            [ITEM, '2'],
            [MOVED, '3'],
        ]);
        const trees = { base: held(ITEM, '1'), ours, theirs: held(ITEM, '1') };

        expect(mergeCases(trees, () => MOVED, [ITEM, MOVED]).map((each) => each.path)).toEqual([
            MOVED,
        ]);
    });
});
