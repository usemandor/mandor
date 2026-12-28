import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { CARD_LINE_HEIGHT } from '../../src/components/card/card-line-height.js';
import { TABLE_ROW_HEIGHT } from '../../src/components/table/table-row-height.js';
import { RowLabel, Tree, TreeRow, useRowWindow, type TreeLine } from '../../src/index.js';
import { scaleTokenValues } from '../../src/styles/token-scale-values.js';
import { tabOfTest } from '../../src/testing/view-memory.js';

/** One line of the tree is one row of the scale, whatever it measures today. */
const ROW = Number.parseFloat(scaleTokenValues['mandor-height-row']);

const LINES: readonly TreeLine[] = Array.from({ length: 500 }, (_, index) => ({
    id: `line-${String(index)}`,
    level: 1,
}));

function LongTree() {
    const [selected, setSelected] = useState<string[]>([]);

    return (
        <Tree
            label="Largo"
            lines={LINES}
            onExpandedChange={() => undefined}
            onSelectedChange={setSelected}
            selected={selected}
        >
            {LINES.map((line) => (
                <TreeRow key={line.id}>
                    <RowLabel>{line.id}</RowLabel>
                </TreeRow>
            ))}
        </Tree>
    );
}

function line(name: string): HTMLElement {
    return screen.getByRole('treeitem', { name });
}

/** jsdom lays nothing out, so the scroll is written where the window reads it. */
function scrolledTo(index: number): void {
    const tree = screen.getByRole('tree');

    tree.scrollTop = index * ROW;
    fireEvent.scroll(tree);
}

/** A list of five hundred table rows, with its height written down. */
function TallRows({ rowHeight }: { rowHeight?: number }) {
    const view = useRowWindow({
        count: 500,
        keyOf: (index) => index,
        rowHeight,
        scroller: () => null,
    });

    return <output aria-label="Total">{view.total}</output>;
}

/** A list that measures the rows it draws; without its scroller it draws none. */
function Measured({ scrolls }: { scrolls: boolean }) {
    const box = useRef<HTMLDivElement>(null);
    const view = useRowWindow({
        count: 500,
        keyOf: (index) => index,
        scroller: () => (scrolls ? box.current : null),
    });

    return (
        <div data-part="measured-box" ref={box}>
            <output aria-label="Total">{view.total}</output>
            <ul>
                {view.drawn.map(({ index, key }) => (
                    <li data-index={index} key={key} ref={view.measure} />
                ))}
            </ul>
        </div>
    );
}

function total(): string {
    return screen.getByRole('status', { name: 'Total' }).textContent;
}

describe('the window of a long list of rows, under a tree (useRowWindow)', () => {
    it('draws a screenful of lines and not the whole tree', () => {
        render(<LongTree />);

        const drawn = screen.getAllByRole('treeitem');

        expect(drawn.length).toBeLessThan(40);
        expect(drawn[0]).toHaveAccessibleName('line-0');
    });

    it('draws the lines a scroll brings into view, where they stand in the whole tree', () => {
        render(<LongTree />);
        scrolledTo(300);

        expect(line('line-300').parentElement).toHaveAttribute(
            'data-offset',
            `${String(300 * ROW)}px`,
        );
        expect(screen.queryByRole('treeitem', { name: 'line-100' })).toBeNull();
    });

    /** The arrow decides where the focus goes before that line is drawn: useTreeFocus claims it. */
    it('brings the focus to a line that stood out of the window', () => {
        render(<LongTree />);
        act(() => {
            line('line-0').focus();
        });

        fireEvent.keyDown(line('line-0'), { key: 'End' });

        expect(line('line-499')).toHaveFocus();
        expect(line('line-499')).toHaveAttribute('tabindex', '0');
    });

    /** Taking the focused line out of the DOM would throw the focus to the page. */
    it('keeps the focused line drawn when a scroll takes it out of sight', () => {
        render(<LongTree />);
        act(() => {
            line('line-0').focus();
        });

        scrolledTo(300);

        expect(line('line-0')).toHaveFocus();
        expect(line('line-300')).toBeInTheDocument();
        expect(screen.getAllByRole('treeitem').filter((one) => one.tabIndex === 0)).toEqual([
            line('line-0'),
        ]);
    });
    /** A row of a table or of a card stands taller than a line: counted at one, it comes out short. */
    it.each([
        ['a table', TABLE_ROW_HEIGHT],
        ['a card', CARD_LINE_HEIGHT],
    ])('counts the rows of %s nobody measured at the height it gives', (_, rowHeight) => {
        render(<TallRows rowHeight={rowHeight} />);

        expect(rowHeight).toBeGreaterThan(ROW);
        expect(screen.getByRole('status', { name: 'Total' })).toHaveTextContent(
            String(500 * rowHeight),
        );
    });

    it('counts them as lines of the scale when the list gives no height', () => {
        render(<TallRows />);

        expect(screen.getByRole('status', { name: 'Total' })).toHaveTextContent(String(500 * ROW));
    });

    /** Scrolled back to where the reader was, the rows above are counted, not drawn. */
    it('counts at its height a row measured before in the same view, drawn or not', () => {
        const tab = tabOfTest();
        const measured = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockReturnValue(new DOMRect(0, 0, 200, 60));
        const { unmount } = render(
            <tab.Tab>
                <Measured scrolls />
            </tab.Tab>,
        );
        const left = total();

        tab.away(unmount);
        measured.mockRestore();
        render(
            <tab.Tab>
                <Measured scrolls={false} />
            </tab.Tab>,
        );

        expect(left).not.toBe(String(500 * ROW));
        expect(total()).toBe(left);
    });

    /** The compact density packs the lines tighter, and a list already open follows it. */
    it('counts the lines at the height of the density the window changes to', async () => {
        const sheet = document.createElement('style');

        sheet.textContent = ":root[data-density='compact'] { --mandor-height-row: 22px; }";
        document.head.append(sheet);
        const { unmount } = render(<TallRows />);

        await act(async () => {
            document.documentElement.dataset['density'] = 'compact';
            await Promise.resolve();
        });

        expect(screen.getByRole('status', { name: 'Total' })).toHaveTextContent(String(500 * 22));

        // The list goes first: a density taken away under it is an update outside act.
        unmount();
        sheet.remove();
        document.documentElement.removeAttribute('data-density');
    });
});
