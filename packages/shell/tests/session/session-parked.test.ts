import {
    EMPTY_UI_SESSION,
    leavesOf,
    ROOT_GROUP_ID,
    success,
    uiSessionSchema,
    type UiSession,
} from '@mandor/ipc';
import { createFakeBridge } from '@mandor/ipc/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createShellStore, type ShellStoreApi } from '../../src/shell-store.js';
import { declareTabKindSpec } from '../../src/testing/tab-kind.js';

const PAYMENTS = 'mandor://demo/payments/doc/a.md';
const A = { id: 'a', kind: 'doc', resource: PAYMENTS };
const GONE = { id: 'gone', kind: 'retired', resource: 'mandor://demo/payments/doc/b.md' };

let unregister = (): void => undefined;

beforeEach(() => {
    unregister = declareTabKindSpec({ closable: true, icon: 'doc', id: 'doc', title: () => 'Doc' });
});

afterEach(() => {
    unregister();
});

/** A window whose session main keeps between one store and the next. */
function windowsOver(initial: UiSession): { open: () => ShellStoreApi; saved: () => UiSession } {
    let session = initial;
    const bridge = createFakeBridge({
        session: {
            load: () => Promise.resolve(success(session)),
            save: (request) => {
                session = uiSessionSchema.parse(request.session);

                return Promise.resolve(success({}));
            },
        },
    });

    return { open: () => createShellStore(bridge), saved: () => session };
}

describe('the session of a window with several workspaces', () => {
    it('writes down the tabs set aside and brings them back with their sections', async () => {
        const windows = windowsOver(EMPTY_UI_SESSION);
        const first = windows.open();

        await first.getState().loadSession('local');
        first.getState().setActiveWorkspace('payments');
        first.getState().openTab(ROOT_GROUP_ID, A);
        first.getState().setSection(PAYMENTS, 'preview');
        first.getState().setTabState({ a: { draft: 'kept' } });
        first.getState().setActiveWorkspace('billing');
        await first.getState().flushSession();

        expect(Object.keys(windows.saved().parked ?? {})).toEqual(['payments']);

        const second = windows.open();

        await second.getState().loadSession('local');
        second.getState().setActiveWorkspace('payments');

        expect(leavesOf(second.getState().grid)[0]?.tabs).toEqual([A]);
        expect(second.getState().sections).toEqual({ [PAYMENTS]: 'preview' });
        expect(second.getState().tabState).toEqual({ a: { draft: 'kept' } });
    });

    it('reads a tab set aside the way it reads the ones in front', async () => {
        const windows = windowsOver({
            ...EMPTY_UI_SESSION,
            activeWorkspaceId: 'billing',
            parked: {
                payments: {
                    activeGroupId: 'two',
                    grid: {
                        kind: 'branch',
                        axis: 'row',
                        sizes: [50, 50],
                        children: [
                            { kind: 'leaf', id: ROOT_GROUP_ID, tabs: [A], activeTab: 'a' },
                            { kind: 'leaf', id: 'two', tabs: [GONE], activeTab: 'gone' },
                        ],
                    },
                },
            },
        });
        const api = windows.open();

        await api.getState().loadSession('local');
        api.getState().setActiveWorkspace('payments');

        expect(api.getState().grid).toEqual({
            kind: 'leaf',
            id: ROOT_GROUP_ID,
            tabs: [A],
            activeTab: 'a',
        });
        expect(api.getState().activeGroupId).toBe(ROOT_GROUP_ID);
    });

    it('opens a session written before the tabs of each workspace were kept', async () => {
        const windows = windowsOver({
            ...EMPTY_UI_SESSION,
            activeWorkspaceId: 'payments',
            grid: { kind: 'leaf', id: ROOT_GROUP_ID, tabs: [A], activeTab: 'a' },
        });
        const api = windows.open();

        await api.getState().loadSession('local');

        expect(leavesOf(api.getState().grid)[0]?.tabs).toEqual([A]);
        expect(api.getState().parked).toEqual({});
    });
});
