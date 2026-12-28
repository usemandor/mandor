import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CHANGES_TAB_KIND, openChanges } from '../../src/changes/open-changes.js';
import { selectActiveTabId, selectTabs } from '../../src/selectors.js';
import { shellStore } from '../../src/shell-store.js';

beforeEach(() => {
    shellStore.getState().reset();
});

afterEach(() => {
    shellStore.getState().reset();
});

describe('opening the changes page', () => {
    it('opens one tab for the window and puts it in front', () => {
        openChanges();
        openChanges('team');

        expect(selectTabs(shellStore.getState()).map((tab) => tab.kind)).toEqual([
            CHANGES_TAB_KIND,
        ]);
        expect(selectActiveTabId(shellStore.getState())).toBe(CHANGES_TAB_KIND);
    });

    it('shows the history of the origin asked for, and of the open one when none is', () => {
        openChanges('team');
        expect(shellStore.getState().changesOriginId).toBe('team');

        openChanges();
        expect(shellStore.getState().changesOriginId).toBeNull();
    });
});
