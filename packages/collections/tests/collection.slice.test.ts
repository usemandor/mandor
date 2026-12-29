import { describe, expect, it } from 'vitest';

import { initialCollectionSlice } from '../src/collection.slice.js';

describe('the collection of a window before anything is read', () => {
    it('has no tree, no examples open, nothing taken and nothing being asked', () => {
        expect(initialCollectionSlice()).toEqual({
            nodes: [],
            read: [],
            pending: [],
            treeOf: null,
            reading: false,
            examplesOpen: {},
            renaming: null,
            justMade: false,
            selected: [],
            deleting: null,
            error: null,
        });
    });

    /** A window that reset would otherwise inherit what the one before it had opened and taken. */
    it('hands out a fresh slice every time, so no two windows share what they hold', () => {
        const first = initialCollectionSlice();
        const second = initialCollectionSlice();

        first.selected.push('pedidos');
        first.examplesOpen['events'] = ['pedidos'];

        expect(second.selected).toEqual([]);
        expect(second.examplesOpen).toEqual({});
        expect(first.nodes).not.toBe(second.nodes);
    });
});
