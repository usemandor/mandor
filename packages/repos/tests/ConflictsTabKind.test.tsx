import { openConflicts, selectTabs, shellStore, tabKindOf } from '@mandor/shell';
import { translatorIn } from '@mandor/shell/testing/tab-kind';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConflictsTabKind } from '../src/index.js';
import { conflictsPageStore } from '../src/lib/conflicts-page-store.js';
import { forgetPage, summaryOf } from './support/conflict-fixtures.js';

let unregister: () => void = () => undefined;

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    unregister = render(<ConflictsTabKind />).unmount;
});

afterEach(() => {
    cleanup();
    unregister();
    forgetPage();
    shellStore.getState().reset();
});

describe('the tab of everything that clashed (ConflictsTabKind)', () => {
    it('is one closable tab, whichever file opened it', () => {
        openConflicts('one');
        openConflicts('two');

        expect(selectTabs(shellStore.getState()).map((tab) => tab.kind)).toEqual(['conflicts']);
        expect(tabKindOf('conflicts').closable).toBe(true);
        expect(tabKindOf('conflicts').title('mandor://_app/conflicts', translatorIn())).toBe(
            'Conflicts',
        );
    });

    it('forgets on closing what is no longer waiting', () => {
        const waiting = summaryOf();
        const gone = summaryOf({ id: 'bbbbbbbbbbbbbbbb' });
        const forget = vi.spyOn(conflictsPageStore.getState(), 'forget');

        shellStore.setState({ activeOriginId: 'team', conflicts: [waiting] });
        conflictsPageStore.getState().see([waiting, gone]);
        openConflicts(waiting.id);

        const [tab] = selectTabs(shellStore.getState());

        shellStore.getState().closeTab(shellStore.getState().activeGroupId, tab?.id ?? '');

        expect(forget).toHaveBeenCalledWith([waiting]);
    });
});
