import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RowLabel } from '../../../src/components/row/RowLabel.js';
import { TreeRow } from '../../../src/components/row/TreeRow.js';
import { Tree } from '../../../src/components/tree/Tree.js';
import { allByPart } from '../../../src/testing/by-part.js';

const lines = [
    { id: 'a', level: 1 },
    { id: 'b', level: 1 },
];

function renderList(onActivate = vi.fn()) {
    render(
        <Tree
            flat
            label="Documents"
            lines={lines}
            onActivate={onActivate}
            onExpandedChange={vi.fn()}
        >
            <TreeRow checked description="2 notes">
                <RowLabel>Catalog</RowLabel>
                <button tabIndex={-1} type="button">
                    Notes
                </button>
                <button tabIndex={-1} type="button">
                    Update
                </button>
            </TreeRow>
            <TreeRow unavailable>
                <RowLabel>Broken</RowLabel>
            </TreeRow>
        </Tree>,
    );
}

describe('a flat tree, a list of choices whose lines are walked sideways (row-walk)', () => {
    afterEach(() => {
        cleanup();
    });

    it('says what each line is and keeps no gutter', () => {
        renderList();

        const row = screen.getByRole('treeitem', { name: 'Catalog' });

        expect(row.getAttribute('aria-checked')).toBe('true');
        expect(row.getAttribute('aria-description')).toBe('2 notes');
        expect(screen.getByRole('treeitem', { name: 'Broken' }).getAttribute('aria-disabled')).toBe(
            'true',
        );
        expect(allByPart('row-gutter', row)).toEqual([]);
    });

    it('walks into the controls of a line with the side arrows and back', () => {
        renderList();
        const row = screen.getByRole('treeitem', { name: 'Catalog' });
        const notes = screen.getByRole('button', { name: 'Notes' });
        const update = screen.getByRole('button', { name: 'Update' });

        act(() => {
            row.focus();
        });

        fireEvent.keyDown(row, { key: 'ArrowRight' });
        expect(document.activeElement).toBe(notes);

        fireEvent.keyDown(notes, { key: 'ArrowRight' });
        expect(document.activeElement).toBe(update);

        fireEvent.keyDown(update, { key: 'ArrowRight' });
        expect(document.activeElement).toBe(update);

        fireEvent.keyDown(update, { key: 'ArrowLeft' });
        fireEvent.keyDown(notes, { key: 'ArrowLeft' });
        expect(document.activeElement).toBe(row);
    });

    it('still walks the lines with the other arrows', () => {
        const onActivate = vi.fn();

        renderList(onActivate);
        const row = screen.getByRole('treeitem', { name: 'Catalog' });

        act(() => {
            row.focus();
        });

        fireEvent.keyDown(row, { key: ' ' });

        expect(onActivate).toHaveBeenCalledWith('a', expect.objectContaining({ space: true }));
    });
});
