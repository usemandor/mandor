import { ROOT_GROUP_ID } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    closeTabsOf,
    freeTabId,
    openResourceTab,
    showTab,
    tabShowing,
} from '../../src/resource/resource-tabs.js';
import { shellStore } from '../../src/shell-store.js';
import { takenTabIds } from '../../src/workspace/parked-layouts.js';

const README = 'mandor://local-apis/events/doc/readme.md';

function open(groupId: string, id: string, kind = 'doc'): void {
    shellStore.getState().openTab(groupId, { id, kind, resource: README });
}

function taken(): ReadonlySet<string> {
    return takenTabIds(shellStore.getState());
}

beforeEach(() => {
    shellStore.getState().reset();
});

afterEach(() => {
    // The window schedules a session save on every change; nothing here waits for it.
    shellStore.getState().reset();
});

describe('the id of one more view of a resource', () => {
    it('takes the lowest number free in every group, so ids do not run away', () => {
        expect(freeTabId(taken(), 'doc')).toBe('doc-1');

        const beside = shellStore.getState().splitGroup(ROOT_GROUP_ID, 'row');

        open(ROOT_GROUP_ID, 'doc-1');
        open(beside, 'doc-3');

        expect(freeTabId(taken(), 'doc')).toBe('doc-2');
        expect(freeTabId(taken(), 'doc-preview')).toBe('doc-preview-1');
    });

    it('does not repeat the id of a tab set aside in another workspace', () => {
        shellStore.getState().setActiveWorkspace('events');
        open(ROOT_GROUP_ID, 'doc-1');
        shellStore.getState().setActiveWorkspace('billing');

        expect(freeTabId(taken(), 'doc')).toBe('doc-2');
    });
});

describe('where a resource is already open', () => {
    it('tells apart two kinds showing one file', () => {
        const beside = shellStore.getState().splitGroup(ROOT_GROUP_ID, 'row');

        open(ROOT_GROUP_ID, 'doc-1');
        open(beside, 'doc-preview-1', 'doc-preview');

        const grid = shellStore.getState().grid;

        expect(tabShowing(grid, README, 'doc')).toEqual({
            groupId: ROOT_GROUP_ID,
            tabId: 'doc-1',
        });
        expect(tabShowing(grid, README, 'doc-preview')?.tabId).toBe('doc-preview-1');
        expect(tabShowing(grid, 'mandor://x/y/doc/z.md', 'doc')).toBeNull();
    });

    it('brings it forward with the focus of its group', () => {
        const beside = shellStore.getState().splitGroup(ROOT_GROUP_ID, 'row');

        open(beside, 'doc-1');
        open(beside, 'doc-2');
        shellStore.getState().focusGroup(ROOT_GROUP_ID);
        showTab({ groupId: beside, tabId: 'doc-1' });

        expect(shellStore.getState().activeGroupId).toBe(beside);
    });
});

describe('showing a resource', () => {
    function tabs(): number {
        return taken().size;
    }

    it('opens it once, beside when asked, and closes all of it', () => {
        openResourceTab({ kind: 'doc', resource: README });
        openResourceTab({ kind: 'doc', resource: README, preview: true });
        openResourceTab({ kind: 'doc', resource: README });

        expect(tabs()).toBe(1);

        openResourceTab({ kind: 'doc-preview', resource: README, aside: true });

        expect(tabs()).toBe(2);

        closeTabsOf(README);

        expect(tabs()).toBe(0);
    });
});
