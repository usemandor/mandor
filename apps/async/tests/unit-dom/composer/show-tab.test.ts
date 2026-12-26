import { ROOT_GROUP_ID } from '@mandor/ipc';
import { selectActiveTabId, shellStore } from '@mandor/shell';
import { afterEach, describe, expect, it } from 'vitest';

import { showTab } from '../../../src/renderer/composer/show-tab.js';

function openTab(id: string): void {
    shellStore.getState().openTab(ROOT_GROUP_ID, { id, kind: 'item', resource: id });
}

afterEach(() => {
    shellStore.getState().reset();
});

describe('bringing a tab to the front (showTab)', () => {
    it('makes the tab the active one and says it is open', () => {
        openTab('first');
        openTab('second');

        expect(showTab('first')).toBe(true);
        expect(selectActiveTabId(shellStore.getState())).toBe('first');
    });

    it('leaves the window as it was for a tab it does not have', () => {
        openTab('first');

        expect(showTab('gone')).toBe(false);
        expect(selectActiveTabId(shellStore.getState())).toBe('first');
    });
});
