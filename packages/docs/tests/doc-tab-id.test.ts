import { ROOT_GROUP_ID } from '@mandor/ipc';
import { shellStore, takenTabIds } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { nextDocTabId } from '../src/lib/doc-tab-id.js';

const README = 'mandor://local-apis/events/doc/readme.md';

function open(groupId: string, id: string): void {
    shellStore.getState().openTab(groupId, { id, kind: 'doc', resource: README });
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

describe('the id of one more view of a doc', () => {
    it('starts at one when nothing is open', () => {
        expect(nextDocTabId(taken())).toBe('doc-1');
    });

    it('takes the lowest number that is free, so ids do not run away', () => {
        open(ROOT_GROUP_ID, 'doc-1');
        open(ROOT_GROUP_ID, 'doc-3');

        expect(nextDocTabId(taken())).toBe('doc-2');
    });

    it('looks in every group of the window', () => {
        const beside = shellStore.getState().splitGroup(ROOT_GROUP_ID, 'row');

        open(ROOT_GROUP_ID, 'doc-1');
        open(beside, 'doc-2');

        expect(nextDocTabId(taken())).toBe('doc-3');
    });

    it('does not repeat the id of a note set aside in another workspace', () => {
        shellStore.getState().setActiveWorkspace('events');
        open(ROOT_GROUP_ID, 'doc-1');
        shellStore.getState().setActiveWorkspace('billing');

        expect(nextDocTabId(taken())).toBe('doc-2');
    });

    it('numbers each prefix on its own', () => {
        open(ROOT_GROUP_ID, 'doc-1');

        expect(nextDocTabId(taken(), 'doc-preview')).toBe('doc-preview-1');
    });
});
