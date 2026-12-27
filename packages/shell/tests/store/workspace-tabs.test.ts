import { leavesOf, ROOT_GROUP_ID } from '@mandor/ipc';
import { createFakeBridge } from '@mandor/ipc/testing';
import { formatResourceUri } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { allResources, takenTabIds } from '../../src/index.js';
import { createShellStore, type ShellStoreApi } from '../../src/shell-store.js';
import { declareTabKindSpec } from '../../src/testing/tab-kind.js';

const PAYMENTS = 'mandor://demo/payments/doc/a.md';
const BILLING = 'mandor://demo/billing/doc/b.md';
const PAGE = formatResourceUri({ scope: 'app', name: 'workspaces' });

const A = { id: 'a', kind: 'doc', resource: PAYMENTS };
const B = { id: 'b', kind: 'doc', resource: BILLING };
const WORKSPACES = { id: 'workspaces', kind: 'doc', resource: PAGE };

const closed = vi.fn();
const release = vi.fn();
let unregister = (): void => undefined;

beforeEach(() => {
    closed.mockReset();
    release.mockReset();
    unregister = declareTabKindSpec({
        closable: true,
        closed,
        icon: 'doc',
        id: 'doc',
        release,
        title: () => 'Doc',
    });
});

afterEach(() => {
    unregister();
});

/** A window standing in the payments workspace. */
function inPayments(): ShellStoreApi {
    const api = createShellStore(createFakeBridge());

    api.getState().setActiveWorkspace('payments');

    return api;
}

function idsOf(api: ShellStoreApi): string[] {
    return leavesOf(api.getState().grid).flatMap((leaf) => leaf.tabs.map((tab) => tab.id));
}

describe('the tabs of a window that changes workspace', () => {
    it('brings back the arrangement and the focused group of the workspace it returns to', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);

        const right = api.getState().splitGroup(ROOT_GROUP_ID, 'row');

        api.getState().openTab(right, { ...A, id: 'a-again' });

        const left = api.getState().grid;

        api.getState().setActiveWorkspace('billing');

        expect(idsOf(api)).toEqual([]);
        expect(leavesOf(api.getState().grid)).toHaveLength(1);
        expect(api.getState().resources).toEqual({});

        api.getState().openTab(api.getState().activeGroupId, B);
        api.getState().setActiveWorkspace('payments');

        expect(api.getState().grid).toEqual(left);
        expect(api.getState().activeGroupId).toBe(right);
        expect(api.getState().resources).toEqual({
            [PAYMENTS]: { missing: false, tabs: ['a', 'a-again'] },
        });

        api.getState().setActiveWorkspace('billing');

        expect(idsOf(api)).toEqual(['b']);
    });

    it('changes nothing when asked for the workspace it is already in', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);

        const before = api.getState();

        api.getState().setActiveWorkspace('payments');

        expect(api.getState()).toBe(before);
    });

    it('hands the arrangement of a window without a workspace to the first one it enters', () => {
        const api = createShellStore(createFakeBridge());

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().setActiveWorkspace('payments');

        expect(idsOf(api)).toEqual(['a']);
    });

    it('empties the window that is left without a workspace and keeps what it had', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().setActiveWorkspace(null);

        expect(idsOf(api)).toEqual([]);

        api.getState().setActiveWorkspace('payments');

        expect(idsOf(api)).toEqual(['a']);
    });

    /** A page of the app belongs to no workspace: it stays with the window, in front if it was. */
    it('takes the pages of the app along, and keeps in front the one that was in front', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().openTab(ROOT_GROUP_ID, WORKSPACES);
        api.getState().setActiveWorkspace('billing');

        expect(idsOf(api)).toEqual(['workspaces']);

        api.getState().openTab(api.getState().activeGroupId, B);
        api.getState().setActiveWorkspace('payments');

        expect(idsOf(api)).toEqual(['a', 'workspaces']);
        expect(leavesOf(api.getState().grid)[0]?.activeTab).toBe('a');
        expect(closed).not.toHaveBeenCalled();
    });

    it('does not take the page of the app out of the front of a workspace left behind it', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().openTab(ROOT_GROUP_ID, WORKSPACES);
        api.getState().setActiveWorkspace('billing');

        expect(leavesOf(api.getState().grid)[0]?.activeTab).toBe('workspaces');
    });

    /** Setting a tab aside is not closing it: nothing is asked of its kind. */
    /** A session written before each workspace kept its own can show them side by side. */
    it('takes a tab of another workspace along until it is in its own', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().openTab(ROOT_GROUP_ID, B);
        api.getState().setActiveWorkspace('billing');

        expect(idsOf(api)).toEqual(['b']);

        api.getState().setActiveWorkspace('payments');

        expect(idsOf(api)).toEqual(['a']);
    });

    it('reopens a closed page of the app in whichever workspace the window is in', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, WORKSPACES);
        api.getState().closeTab(ROOT_GROUP_ID, 'workspaces');
        api.getState().setActiveWorkspace('billing');
        api.getState().reopenTab();

        expect(idsOf(api)).toEqual(['workspaces']);
    });

    it('does not close what it sets aside', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().setActiveWorkspace('billing');

        expect(closed).not.toHaveBeenCalled();
        expect(release).not.toHaveBeenCalled();
        expect(api.getState().closedTabs).toEqual([]);
    });

    it('reopens in each workspace only what was closed there', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().closeTab(ROOT_GROUP_ID, 'a');
        api.getState().setActiveWorkspace('billing');
        api.getState().reopenTab();

        expect(idsOf(api)).toEqual([]);

        api.getState().setActiveWorkspace('payments');
        api.getState().reopenTab();

        expect(idsOf(api)).toEqual(['a']);
    });

    it('starts what only lasts a moment from nothing', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().toggleMaximized();
        api.getState().setListingGroup(ROOT_GROUP_ID);
        api.getState().setRevealing(PAYMENTS);
        api.getState().walkRecent(1, 'a');
        api.getState().setActiveWorkspace('billing');

        expect(api.getState()).toMatchObject({
            listingGroupId: null,
            maximizedGroupId: null,
            openedTabId: null,
            recentTabs: { [ROOT_GROUP_ID]: [] },
            recentWalk: null,
            revealing: null,
        });
    });

    it('keeps the section of a resource set aside when a tab of another workspace closes', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().setSection(PAYMENTS, 'preview');
        api.getState().setActiveWorkspace('billing');
        api.getState().openTab(ROOT_GROUP_ID, B);
        api.getState().closeTab(ROOT_GROUP_ID, 'b');

        expect(api.getState().sections).toEqual({ [PAYMENTS]: 'preview' });
    });

    it('follows a resource that moved or went away while it was set aside', () => {
        const api = inPayments();
        const renamed = 'mandor://demo/payments/doc/c.md';

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().openTab(ROOT_GROUP_ID, { ...A, id: 'closed' });
        api.getState().closeTab(ROOT_GROUP_ID, 'closed');
        api.getState().setSection(PAYMENTS, 'preview');
        api.getState().setActiveWorkspace('billing');
        api.getState().moveResource(PAYMENTS, renamed);
        api.getState().setActiveWorkspace('payments');

        expect(api.getState().resources).toEqual({ [renamed]: { missing: false, tabs: ['a'] } });
        expect(api.getState().closedTabs[0]?.tab.resource).toBe(renamed);
        expect(api.getState().sections).toEqual({ [renamed]: 'preview' });

        api.getState().setActiveWorkspace('billing');
        api.getState().removeResource(renamed);
        api.getState().setActiveWorkspace('payments');

        expect(api.getState().resources[renamed]?.missing).toBe(true);
        expect(api.getState().closedTabs).toEqual([]);
    });

    it('lets go of the tabs of a workspace it forgets, as closing them would', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().openTab(ROOT_GROUP_ID, { ...A, id: 'a-again' });
        api.getState().setSection(PAYMENTS, 'preview');
        api.getState().setActiveWorkspace('billing');
        api.getState().forgetWorkspace('payments');

        expect(closed.mock.calls).toEqual([['a'], ['a-again']]);
        expect(release.mock.calls).toEqual([['a-again', PAYMENTS]]);
        expect(api.getState().parked).toEqual({});
        expect(api.getState().sections).toEqual({});
    });

    it('forgets every workspace with the origin it leaves', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().setActiveWorkspace('billing');
        api.getState().closeOrigin();

        expect(api.getState().parked).toEqual({});
    });

    it('names what every workspace of the window looks at, the one in front first', () => {
        const api = inPayments();

        api.getState().openTab(ROOT_GROUP_ID, A);
        api.getState().openTab(ROOT_GROUP_ID, { ...A, id: 'closed' });
        api.getState().closeTab(ROOT_GROUP_ID, 'closed');
        api.getState().setActiveWorkspace('billing');
        api.getState().openTab(ROOT_GROUP_ID, B);

        expect(allResources(api.getState())).toEqual([BILLING, PAYMENTS]);
        expect([...takenTabIds(api.getState())].sort()).toEqual(['a', 'b', 'closed']);
    });
});
