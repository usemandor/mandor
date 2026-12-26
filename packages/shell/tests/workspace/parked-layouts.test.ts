import { ROOT_GROUP_ID } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { tabOpened } from '../../src/grid/grid-changes.js';
import { initialLayout } from '../../src/ui.slice.js';
import {
    allResources,
    openTabIds,
    parkedMoved,
    parkedRemoved,
    takenTabIds,
    type ParkedLayout,
} from '../../src/workspace/parked-layouts.js';

const HERE = 'mandor://demo/payments/doc/a.md';
const AWAY = 'mandor://demo/billing/doc/b.md';
const SHUT = 'mandor://demo/billing/doc/c.md';
const MOVED = 'mandor://demo/billing/doc/moved.md';

function docTab(id: string, resource: string) {
    return { id, kind: 'doc', resource };
}

const billing: ParkedLayout = {
    ...tabOpened(initialLayout(), ROOT_GROUP_ID, docTab('b', AWAY)),
    closedTabs: [{ groupId: ROOT_GROUP_ID, index: 0, tab: docTab('c', SHUT) }],
};
const payments = {
    ...tabOpened(initialLayout(), ROOT_GROUP_ID, docTab('a', HERE)),
    parked: { billing },
};

describe('the arrangements set aside', () => {
    it('counts what every workspace of the window holds, the one in front first', () => {
        expect(allResources(payments)).toEqual([HERE, AWAY]);
        expect([...openTabIds(payments)]).toEqual(['a', 'b']);
        expect([...takenTabIds(payments)]).toEqual(['a', 'b', 'c']);
    });

    it('follows a resource that moved, in its open tabs and in its closed ones', () => {
        const open = parkedMoved(payments.parked, AWAY, MOVED);
        const closed = parkedMoved(payments.parked, SHUT, MOVED);

        expect(allResources({ ...payments, parked: open })).toEqual([HERE, MOVED]);
        expect(closed['billing']?.closedTabs.map(({ tab }) => tab.resource)).toEqual([MOVED]);
    });

    it('marks the open tab of a resource that is gone, and forgets the closed one', () => {
        const open = parkedRemoved(payments.parked, AWAY);
        const closed = parkedRemoved(payments.parked, SHUT);

        expect([...openTabIds({ ...payments, parked: open })]).toEqual(['a', 'b']);
        expect(open['billing']?.resources[AWAY]?.missing).toBe(true);
        expect(closed['billing']?.closedTabs).toEqual([]);
    });
});
