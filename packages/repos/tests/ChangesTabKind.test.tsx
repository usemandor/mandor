import { openChanges, selectTabs, shellStore, tabKindOf } from '@mandor/shell';
import { translatorIn } from '@mandor/shell/testing/tab-kind';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChangesTabKind } from '../src/index.js';
import { changesPageStore } from '../src/lib/changes-page-store.js';

let unregister: () => void = () => undefined;

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    unregister = render(<ChangesTabKind />).unmount;
});

afterEach(() => {
    cleanup();
    unregister();
    changesPageStore.getState().reset();
    shellStore.getState().reset();
});

describe('the tab of the history of an origin (ChangesTabKind)', () => {
    it('is one closable tab, whichever origin opened it', () => {
        openChanges('one');
        openChanges('two');

        expect(selectTabs(shellStore.getState()).map((tab) => tab.kind)).toEqual(['changes']);
        expect(tabKindOf('changes').closable).toBe(true);
        expect(tabKindOf('changes').title('mandor://_app/changes', translatorIn())).toBe('Changes');
    });

    it('keeps nothing of the page once closed', () => {
        openChanges('one');
        changesPageStore.getState().select('abc');

        const [tab] = selectTabs(shellStore.getState());

        shellStore.getState().closeTab(shellStore.getState().activeGroupId, tab?.id ?? '');

        expect(changesPageStore.getState().selected).toBeNull();
    });
});
