import type { ConflictSummary } from '@mandor/ipc';
import { selectActiveTabId, shellStore, TabProvider } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ConnectionRow } from '../../../../src/renderer/features/connections/components/sidebar/ConnectionRow.js';
import { ConnectionRowMenu } from '../../../../src/renderer/features/connections/components/sidebar/ConnectionRowMenu.js';
import { TabConflictMark } from '../../../../src/renderer/features/connections/components/tab/TabConflictMark.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';
import { connectionEntity } from '../../../../src/renderer/features/connections/lib/connection-entity.js';
import { connectionResource } from '../../../../src/renderer/features/connections/lib/connection-resource.js';

import { AppProviders } from '../../support/app-providers.js';
import { fakeConnection } from './support/fake-connections.js';

const ECHO = fakeConnection('echo', 'Echo');
const SCOPE = { workspaceId: 'events' };
const CLASH: ConflictSummary = {
    at: '2026-10-07T10:00:00.000Z',
    entity: connectionEntity('events', 'echo'),
    id: 'aaaaaaaaaaaaaaaa',
    name: 'Echo',
    open: 1,
    place: {},
    sections: ['url'],
    source: 'merge',
};

beforeEach(() => {
    connectionsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setConflicts([CLASH]);
});

afterEach(() => {
    cleanup();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
});

describe('a connection whose changes clash', () => {
    it('wears the mark on its row and loses it once answered', () => {
        render(<ConnectionRow connection={ECHO} scope={SCOPE} />, { wrapper: AppProviders });

        expect(screen.getByRole('img', { name: 'Has a conflict' })).toBeVisible();

        act(() => {
            shellStore.getState().setConflicts([]);
        });

        expect(screen.queryByRole('img', { name: 'Has a conflict' })).toBeNull();
    });

    it('offers going to the clash from the menu of its row', async () => {
        render(<ConnectionRowMenu connection={ECHO} onRename={() => undefined} scope={SCOPE} />, {
            wrapper: AppProviders,
        });
        fireEvent.pointerDown(screen.getByRole('button', { name: 'Connection actions' }), {
            button: 0,
            ctrlKey: false,
        });
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Resolve conflict' }));

        expect(selectActiveTabId(shellStore.getState())).toBe('conflicts');
        expect(shellStore.getState().shownConflict).toBe(CLASH.id);
    });

    it('wears the same mark on its tab', () => {
        const resource = connectionResource('local', 'events', 'echo');

        render(
            <TabProvider value={{ resource, tabId: 'connection-1' }}>
                <TabConflictMark />
            </TabProvider>,
            { wrapper: AppProviders },
        );

        expect(screen.getByRole('img', { name: 'Has a conflict' })).toBeVisible();
    });
});
