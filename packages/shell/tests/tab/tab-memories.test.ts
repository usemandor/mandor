import { ROOT_GROUP_ID } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { shellStore } from '../../src/shell-store.js';
import { memoryOfTab } from '../../src/tab/tab-memories.js';

const ONE = { id: 'one', kind: 'doc', resource: 'mandor://demo/payments/doc/one.md' };
const TWO = { id: 'two', kind: 'doc', resource: 'mandor://demo/payments/doc/two.md' };

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.getState().setActiveWorkspace('payments');
    shellStore.getState().openTab(ROOT_GROUP_ID, ONE);
});

/** Something a tab holds until it is closed, and the spy that hears it let go. */
function holding(tabId: string) {
    const release = vi.fn();

    memoryOfTab(tabId).hold('document', () => release);

    return release;
}

describe('the memory of each tab', () => {
    it('is one for as long as the tab is open', () => {
        const memory = memoryOfTab('one');
        const release = holding('one');

        shellStore.getState().openTab(ROOT_GROUP_ID, TWO);

        expect(memoryOfTab('one')).toBe(memory);
        expect(release).not.toHaveBeenCalled();
    });

    it('lets go of everything when the tab is closed', () => {
        const memory = memoryOfTab('one');
        const release = holding('one');

        shellStore.getState().closeTab(ROOT_GROUP_ID, 'one');

        expect(release).toHaveBeenCalledOnce();
        expect(memoryOfTab('one')).not.toBe(memory);
    });

    it('stays while the workspace of the tab is not in front', () => {
        const memory = memoryOfTab('one');
        const release = holding('one');

        shellStore.getState().setActiveWorkspace('billing');

        expect(release).not.toHaveBeenCalled();
        expect(memoryOfTab('one')).toBe(memory);

        shellStore.getState().forgetWorkspace('payments');

        expect(release).toHaveBeenCalledOnce();
    });
});
