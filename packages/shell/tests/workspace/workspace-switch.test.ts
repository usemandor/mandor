import { leavesOf, ROOT_GROUP_ID, type GridNode } from '@mandor/ipc';
import { formatResourceUri } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { tabOpened } from '../../src/grid/grid-changes.js';
import { initialShellData, type ShellData } from '../../src/shell-data.js';
import { switchedTo } from '../../src/workspace/workspace-switch.js';

const PAYMENTS = 'mandor://demo/payments/doc/a.md';
const PAGE = formatResourceUri({ name: 'workspaces', scope: 'app' });

/** A window standing in payments with these resources open, the last one in front. */
function standing(...resources: string[]): ShellData {
    return resources.reduce<ShellData>(
        (state, resource) => ({
            ...state,
            ...tabOpened(state, ROOT_GROUP_ID, {
                id: resource,
                kind: 'doc',
                resource,
            }),
        }),
        { ...initialShellData(), activeWorkspaceId: 'payments' },
    );
}

function shownBy(grid: GridNode | undefined): string[] {
    return grid === undefined
        ? []
        : leavesOf(grid).flatMap((leaf) => leaf.tabs.map((tab) => tab.resource));
}

describe('the window that changes workspace', () => {
    it('sets aside what is of the workspace it leaves and takes along what is of the app', () => {
        const next = switchedTo(standing(PAYMENTS, PAGE), 'billing');

        expect(next.activeWorkspaceId).toBe('billing');
        expect(shownBy(next.grid)).toEqual([PAGE]);
        expect(shownBy(next.parked?.['payments']?.grid)).toEqual([PAYMENTS]);
    });

    it('brings back what it kept and keeps it aside no longer', () => {
        const away = standing(PAYMENTS);
        const back = switchedTo({ ...away, ...switchedTo(away, 'billing') }, 'payments');

        expect(shownBy(back.grid)).toEqual([PAYMENTS]);
        expect(Object.keys(back.parked ?? {})).toEqual(['billing']);
    });

    it('hands what it shows to the first workspace a window enters', () => {
        const next = switchedTo({ ...standing(PAYMENTS), activeWorkspaceId: null }, 'payments');

        expect(next.activeWorkspaceId).toBe('payments');
        expect(next).not.toHaveProperty('grid');
    });
});
