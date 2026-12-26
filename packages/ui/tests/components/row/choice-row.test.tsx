import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { RowChevron } from '../../../src/components/row/RowChevron.js';
import { RowNote } from '../../../src/components/row/RowNote.js';
import { TreeRow } from '../../../src/components/row/TreeRow.js';
import { TreeRowIndent } from '../../../src/components/row/TreeRowIndent.js';
import { useRowNote } from '../../../src/components/row/useRowNote.js';
import { TooltipProvider } from '../../../src/components/tooltip/TooltipProvider.js';
import { Tree } from '../../../src/components/tree/Tree.js';
import { byPart } from '../../../src/testing/by-part.js';

function renderLine(level: number, expanded: boolean | undefined): void {
    render(
        <TooltipProvider>
            <Tree
                chevrons
                flat
                label="Choice"
                lines={[{ expanded, id: 'a', level }]}
                onExpandedChange={vi.fn()}
            >
                <TreeRow description={'one\ntwo'}>
                    <TreeRowIndent>name</TreeRowIndent>
                    <RowNote words={'one\ntwo'} />
                </TreeRow>
            </Tree>
        </TooltipProvider>,
    );
}

/** The keyboard shows what focus shows; the pointer does not. */
async function arrive(row: HTMLElement): Promise<void> {
    await act(async () => {
        fireEvent.keyDown(document.body, { key: 'Tab' });
        row.focus();
        await new Promise((resolve) => {
            requestAnimationFrame(resolve);
        });
    });
}

describe('a line of a flat list with branches', () => {
    it('indents by its level and draws the chevron of a branch', () => {
        renderLine(3, true);

        expect(byPart('row-indent')).toHaveAttribute('data-level', '3');
        expect(byPart('row-indent')).toContainElement(byPart('tree-chevron'));
    });

    it('keeps the gap of the chevron on a leaf', () => {
        renderLine(2, undefined);

        expect(byPart('row-indent').querySelector('[data-part="row-gutter"]')).not.toBeNull();
        expect(byPart('row-indent').querySelector('[data-part="tree-chevron"]')).toBeNull();
        expect(RowChevron).toBeTypeOf('function');
    });

    it('opens its note when the keyboard lands on the line, and closes it on the way out', async () => {
        renderLine(1, undefined);

        const row = screen.getByRole('treeitem');

        await arrive(row);

        expect(screen.getByRole('tooltip').textContent).toBe('one\ntwo');
        expect(byPart('row-note')).toHaveAttribute('aria-hidden', 'true');
        expect(useRowNote).toBeTypeOf('function');

        act(() => {
            row.blur();
        });

        expect(screen.queryByRole('tooltip')).toBeNull();
    });
});
