import type { GridNode } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { maximizedGrid, stillMaximized } from '../../src/grid/grid-maximize.js';

const LEFT: GridNode = { activeTab: null, id: 'root', kind: 'leaf', tabs: [] };
const RIGHT: GridNode = { activeTab: null, id: 'group-2', kind: 'leaf', tabs: [] };
const GRID: GridNode = { axis: 'row', children: [LEFT, RIGHT], kind: 'branch', sizes: [50, 50] };

describe('drawing one group on its own', () => {
    it('draws the whole tree while no group is maximised', () => {
        expect(maximizedGrid(GRID, null)).toBe(GRID);
    });

    it('draws only the group that is maximised, leaving the tree untouched', () => {
        expect(maximizedGrid(GRID, 'group-2')).toBe(RIGHT);
        expect(GRID).toMatchObject({ children: [LEFT, RIGHT] });
    });

    it('draws the whole tree when the group maximised is gone', () => {
        expect(maximizedGrid(GRID, 'group-9')).toBe(GRID);
    });
});

describe('whether a group stays maximised after the window changed', () => {
    const HERE = { activeGroupId: 'root', grid: GRID };

    it('stays while the focus is on it and no group appeared', () => {
        expect(stillMaximized(GRID, HERE, 'root')).toBe('root');
    });

    it('lets go when the focus passes to another group', () => {
        expect(stillMaximized(GRID, { ...HERE, activeGroupId: 'group-2' }, 'root')).toBeNull();
    });

    it('lets go when a group appears, even with the focus where it was', () => {
        const added: GridNode = { ...GRID, children: [LEFT, RIGHT, { ...RIGHT, id: 'group-3' }] };

        expect(stillMaximized(GRID, { ...HERE, grid: added }, 'root')).toBeNull();
    });

    it('lets go when the group is gone', () => {
        expect(stillMaximized(GRID, { ...HERE, grid: RIGHT }, 'root')).toBeNull();
    });

    it('maximises nothing that was not', () => {
        expect(stillMaximized(GRID, HERE, null)).toBeNull();
    });
});
