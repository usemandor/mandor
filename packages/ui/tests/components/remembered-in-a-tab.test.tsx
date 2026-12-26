import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Disclosure } from '../../src/components/collapsible/Disclosure.js';
import { Dialog } from '../../src/components/dialog/Dialog.js';
import { HexView } from '../../src/components/editor/HexView.js';
import { TitleInput } from '../../src/components/input/TitleInput.js';
import { Table } from '../../src/components/table/Table.js';
import { TableHead } from '../../src/components/table/TableHead.js';
import { TableHeaderCell } from '../../src/components/table/TableHeaderCell.js';
import { TooltipProvider } from '../../src/components/tooltip/TooltipProvider.js';
import { allByPart } from '../../src/testing/by-part.js';
import { tabOfTest } from '../../src/testing/view-memory.js';

/** Draws the view in a tab, has the reader change it, covers the tab and comes back. */
function comeBack(view: ReactElement, change: () => void): void {
    const tab = tabOfTest();
    const draw = () => render(<tab.Tab>{view}</tab.Tab>, { wrapper: TooltipProvider });
    const first = draw();

    change();
    tab.away(first.unmount);
    draw();
}

const COLUMNS = [
    { id: 'name', kind: 'fluid', min: 'md', weight: 1 },
    { id: 'value', kind: 'fluid', min: 'md', weight: 1 },
] as const;

function widenName(): void {
    const cell = screen.getByRole('columnheader', { name: 'Name' });
    const [edge] = allByPart('table-resize', cell);

    if (edge === undefined) {
        throw new Error('the column has no edge');
    }

    cell.getBoundingClientRect = () => new DOMRect(0, 0, 200, 28);
    edge.setPointerCapture = () => undefined;
    edge.releasePointerCapture = () => undefined;
    fireEvent.pointerDown(edge, { clientX: 200, pointerId: 1 });
    fireEvent.pointerMove(edge, { clientX: 300, pointerId: 1 });
    fireEvent.pointerUp(edge, { pointerId: 1 });
}

function template(): string {
    return screen.getByRole('table').style.getPropertyValue('--table-columns');
}

afterEach(cleanup);

describe('what the reader set, over a tab that covers it and goes', () => {
    it('leaves a block unfolded', () => {
        comeBack(
            <Disclosure label="Advanced">
                <p>Prefix</p>
            </Disclosure>,
            () => {
                fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
            },
        );

        expect(screen.getByText('Prefix')).toBeVisible();
    });

    it('keeps a name half written', () => {
        comeBack(
            <TitleInput label="Name" onCommit={() => Promise.resolve()} value="Order" />,
            () => {
                fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Order pai' } });
            },
        );

        expect(screen.getByRole('textbox')).toHaveValue('Order pai');
    });

    it('keeps the widths its columns were dragged to', () => {
        let dragged = '';

        comeBack(
            <Table columns={COLUMNS} label="Headers">
                <TableHead>
                    <TableHeaderCell column="name">Name</TableHeaderCell>
                    <TableHeaderCell column="value">Value</TableHeaderCell>
                </TableHead>
            </Table>,
            () => {
                widenName();
                dragged = template();
            },
        );

        expect(dragged).toContain('1.5fr');
        expect(template()).toBe(dragged);
    });

    it('keeps the text column of a dump put away', () => {
        const labels = {
            bytesPerRow: 'Bytes per row',
            copy: 'Copy',
            editor: 'Payload',
            hideText: 'Hide the text',
            showText: 'Show the text',
        };

        comeBack(
            <HexView
                bytes={new Uint8Array([1, 2])}
                labels={labels}
                limit={16}
                modelKey="frame"
                onCopy={() => undefined}
            />,
            () => {
                fireEvent.click(screen.getByRole('button', { name: 'Hide the text' }));
            },
        );

        expect(screen.getByRole('button', { name: 'Show the text' })).toBeTruthy();
    });

    /** A dialog asks anew every time it opens, also over a tab that remembers. */
    it('keeps nothing of what a dialog opened from the tab held', () => {
        comeBack(
            <Dialog closeLabel="Close" onOpenChange={() => undefined} open title="Code">
                <Disclosure label="Advanced">
                    <p>Prefix</p>
                </Disclosure>
            </Dialog>,
            () => {
                fireEvent.click(screen.getByRole('button', { name: 'Advanced' }));
            },
        );

        expect(screen.queryByText('Prefix')).toBeNull();
    });
});
