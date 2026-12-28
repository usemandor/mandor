import type { GridNode } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { gridPointingOf, gridStructureOf } from '../../src/grid/grid-pointing.js';
import type { Tab } from '../../src/tab/tab.js';

function tab(id: string): Tab {
    return { id, kind: 'doc', resource: `mandor://demo/payments/doc/${id}.md` };
}

function split(left: string | null, right: string | null): GridNode {
    return {
        kind: 'branch',
        axis: 'row',
        sizes: [50, 50],
        children: [
            { kind: 'leaf', id: 'root', tabs: [tab('one'), tab('two')], activeTab: left },
            { kind: 'leaf', id: 'g1', tabs: [tab('three')], activeTab: right },
        ],
    };
}

describe('telling the build of a grid from the pointing into it', () => {
    it('builds the same grid whichever tab of a group is in front', () => {
        expect(gridStructureOf(split('one', 'three'))).toBe(gridStructureOf(split('two', null)));
    });

    it('builds again when the tabs of a group change', () => {
        const alone: GridNode = { kind: 'leaf', id: 'root', tabs: [tab('one')], activeTab: 'one' };

        expect(gridStructureOf(split('one', 'three'))).not.toBe(gridStructureOf(alone));
    });

    it('changes the pointing with the tab in front and with the group in front', () => {
        const pointing = gridPointingOf(split('one', 'three'), 'root');

        expect(gridPointingOf(split('two', 'three'), 'root')).not.toBe(pointing);
        expect(gridPointingOf(split('one', 'three'), 'g1')).not.toBe(pointing);
        expect(gridPointingOf(split('one', 'three'), 'root')).toBe(pointing);
    });
});
