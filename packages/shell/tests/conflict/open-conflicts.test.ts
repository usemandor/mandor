import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CONFLICTS_TAB_KIND, openConflicts } from '../../src/conflict/open-conflicts.js';
import { selectActiveTabId, selectTabs } from '../../src/selectors.js';
import { shellStore } from '../../src/shell-store.js';

beforeEach(() => {
    shellStore.getState().reset();
});

afterEach(() => {
    shellStore.getState().reset();
});

describe('opening the conflicts page (open-conflicts)', () => {
    it('opens one tab for the whole origin and puts it in front', () => {
        openConflicts('aaaaaaaaaaaaaaaa');
        openConflicts('bbbbbbbbbbbbbbbb');

        expect(selectTabs(shellStore.getState()).map((tab) => tab.kind)).toEqual([
            CONFLICTS_TAB_KIND,
        ]);
        expect(selectActiveTabId(shellStore.getState())).toBe(CONFLICTS_TAB_KIND);
    });

    it('shows the file asked for, and keeps it when none is asked', () => {
        openConflicts('aaaaaaaaaaaaaaaa');
        openConflicts();

        expect(shellStore.getState().shownConflict).toBe('aaaaaaaaaaaaaaaa');
    });
});
