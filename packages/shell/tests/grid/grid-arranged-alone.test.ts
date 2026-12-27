import { leavesOf, type GridNode } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { placedArrangement } from '../../src/grid/grid-arranged-alone.js';

function leaf(id: string, tab: string): GridNode {
    const resource = `mandor://demo/payments/doc/${tab}.md`;

    return { activeTab: tab, id, kind: 'leaf', tabs: [{ id: tab, kind: 'doc', resource }] };
}

function column(...children: GridNode[]): GridNode {
    return { axis: 'column', children, kind: 'branch', sizes: [50, 50] };
}

const FULL: GridNode = {
    axis: 'row',
    children: [leaf('root', 'one'), leaf('group-2', 'three')],
    kind: 'branch',
    sizes: [70, 30],
};

describe('putting back what was arranged while one group was drawn alone', () => {
    it('takes the arrangement as it is while the whole tree was drawn', () => {
        const arranged = column(leaf('root', 'one'), leaf('group-2', 'three'));

        expect(placedArrangement(FULL, null, arranged, 'group-2')).toEqual({
            focused: 'group-2',
            grid: arranged,
        });
    });

    it('puts it where the lone group stands, and leaves the rest of the tree', () => {
        const arranged = column(leaf('root', 'one'), leaf('1', 'two'));

        expect(placedArrangement(FULL, 'root', arranged, '1')).toEqual({
            focused: '1',
            grid: { ...FULL, children: [arranged, leaf('group-2', 'three')] },
        });
    });

    /** The view names a new group after the ones it draws, so a hidden one can have the name. */
    it('renames a new group that took the name of a hidden one', () => {
        const arranged = column(leaf('root', 'one'), leaf('group-2', 'two'));
        const placed = placedArrangement(FULL, 'root', arranged, 'group-2');
        const ids = leavesOf(placed.grid).map((each) => each.id);

        expect(new Set(ids).size).toBe(3);
        expect(placed.focused).not.toBe('group-2');
        expect(
            leavesOf(placed.grid).find((each) => each.id === placed.focused)?.tabs,
        ).toMatchObject([{ id: 'two' }]);
        expect(leavesOf(placed.grid).find((each) => each.id === 'group-2')?.tabs).toMatchObject([
            { id: 'three' },
        ]);
    });
});
