import type { GridLeaf, GridNode } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { dropChanges, type Drop } from '../../src/grid/drop-changes.js';
import type { Tab } from '../../src/tab/tab.js';

function tab(id: string, pinned = false): Tab {
    const resource = `mandor://demo/payments/doc/${id}.md`;

    return pinned ? { id, kind: 'doc', resource, pinned } : { id, kind: 'doc', resource };
}

/** A group whose tabs are named by the letters, the upper case ones pinned. */
function group(id: string, letters: string): GridLeaf {
    const tabs = Array.from(letters, (letter) => tab(letter, letter !== letter.toLowerCase()));

    return { kind: 'leaf', id, activeTab: tabs[0]?.id ?? null, tabs };
}

function window(left: string, right = 'xy'): GridNode {
    return {
        kind: 'branch',
        axis: 'row',
        sizes: [50, 50],
        children: [group('left', left), group('right', right)],
    };
}

type Aim = Pick<Drop, 'groupId' | 'kind'> & Partial<Pick<Drop, 'overId' | 'position'>>;

/** Whether dragging the tab of the left group, or the whole group for null, is offered there. */
function offered(grid: GridNode, panelId: string | null, aim: Aim): boolean {
    return dropChanges(grid, { from: { groupId: 'left', panelId }, position: 'center', ...aim });
}

const OWN_CONTENT = { groupId: 'left', kind: 'content' } as const;
const OTHER_CONTENT = { groupId: 'right', kind: 'content' } as const;
const OWN_END = { groupId: 'left', kind: 'header_space' } as const;
const OTHER_END = { groupId: 'right', kind: 'header_space' } as const;

function over(overId: string, position: 'left' | 'right', groupId = 'left'): Aim {
    return { groupId, kind: 'tab', overId, position };
}

describe('what a dragged tab is offered', () => {
    it('takes the content of another group, whole or by half', () => {
        expect(offered(window('a'), 'a', OTHER_CONTENT)).toBe(true);
        expect(offered(window('a'), 'a', { ...OTHER_CONTENT, position: 'left' })).toBe(true);
    });

    it('splits its own group only when another tab stays behind', () => {
        const half = { ...OWN_CONTENT, position: 'right' } as const;

        expect(offered(window('ab'), 'a', half)).toBe(true);
        expect(offered(window('a'), 'a', half)).toBe(false);
        expect(offered(window('ab'), 'a', OWN_CONTENT)).toBe(false);
    });

    it('stands beside another tab only where that changes the order', () => {
        const grid = window('abc');

        expect(offered(grid, 'a', over('c', 'left'))).toBe(true);
        expect(offered(grid, 'a', over('c', 'right'))).toBe(true);
        expect(offered(grid, 'c', over('a', 'left'))).toBe(true);
        expect(offered(grid, 'a', over('a', 'right'))).toBe(false);
        expect(offered(grid, 'a', over('b', 'left'))).toBe(false);
        expect(offered(grid, 'b', over('a', 'right'))).toBe(false);
    });

    it('stands beside any tab of another group', () => {
        expect(offered(window('a'), 'a', over('x', 'left', 'right'))).toBe(true);
        expect(offered(window('a'), 'a', over('y', 'right', 'right'))).toBe(true);
    });

    /** The line would not hold: the pinned go first whatever is let go among them. */
    it('keeps the pinned and the rest on their own sides', () => {
        const grid = window('ABcd');

        expect(offered(grid, 'd', over('A', 'left'))).toBe(false);
        expect(offered(grid, 'd', over('A', 'right'))).toBe(false);
        expect(offered(grid, 'd', over('B', 'right'))).toBe(true);
        expect(offered(grid, 'A', over('c', 'right'))).toBe(false);
        expect(offered(grid, 'A', over('c', 'left'))).toBe(true);
        expect(offered(grid, 'A', over('d', 'right'))).toBe(false);
        expect(offered(window('a', 'Xy'), 'a', over('X', 'left', 'right'))).toBe(false);
    });

    it('goes to the end of its own band only when it is not the last and can be', () => {
        expect(offered(window('ab'), 'a', OWN_END)).toBe(true);
        expect(offered(window('ab'), 'b', OWN_END)).toBe(false);
        expect(offered(window('a'), 'a', OWN_END)).toBe(false);
        expect(offered(window('Ab'), 'A', OWN_END)).toBe(false);
        expect(offered(window('AB'), 'A', OWN_END)).toBe(true);
    });

    it('goes to the end of another band, unless it is pinned and loose ones are there', () => {
        expect(offered(window('a'), 'a', OTHER_END)).toBe(true);
        expect(offered(window('A'), 'A', OTHER_END)).toBe(false);
        expect(offered(window('A', 'XY'), 'A', OTHER_END)).toBe(true);
    });
});

describe('what a dragged group is offered', () => {
    it('takes the content or the rest of the band of another group', () => {
        expect(offered(window('Ab'), null, OTHER_CONTENT)).toBe(true);
        expect(offered(window('Ab'), null, OTHER_END)).toBe(true);
    });

    it('takes no tab of another group: the view would append it at the end', () => {
        expect(offered(window('ab'), null, over('x', 'left', 'right'))).toBe(false);
    });

    it('takes nothing of its own group', () => {
        const grid = window('ab');

        expect(offered(grid, null, OWN_CONTENT)).toBe(false);
        expect(offered(grid, null, { ...OWN_CONTENT, position: 'bottom' })).toBe(false);
        expect(offered(grid, null, OWN_END)).toBe(false);
        expect(offered(grid, null, over('b', 'right'))).toBe(false);
    });
});

describe('a place the window does not have', () => {
    it('offers nothing on the edge of the grid, nor to or from a group or a tab it lost', () => {
        expect(offered(window('ab'), 'a', { groupId: 'right', kind: 'edge' })).toBe(false);
        expect(offered(window('ab'), 'a', { groupId: 'gone', kind: 'content' })).toBe(false);
        expect(offered(window('ab'), 'gone', OTHER_END)).toBe(false);
        expect(offered(window('ab'), 'a', over('gone', 'left'))).toBe(false);
    });
});
