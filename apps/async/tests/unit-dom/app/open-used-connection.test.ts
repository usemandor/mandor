import { leavesOf } from '@mandor/ipc';
import type { ConnectionUse } from '@mandor/models';
import { selectOpenResources, shellStore } from '@mandor/shell';
import { afterEach, describe, expect, it } from 'vitest';

import { openUsedConnection } from '../../../src/renderer/app/open-used-connection.js';
import { connectionsStore } from '../../../src/renderer/features/connections/index.js';
import { fakeConnection } from '../features/connections/support/fake-connections.js';

function useOf(id: string, over: Partial<ConnectionUse> = {}): ConnectionUse {
    return { aside: false, id, section: undefined, workspaceId: 'events', ...over };
}

afterEach(() => {
    connectionsStore.setState({ askedSettings: undefined, connections: [] });
    shellStore.getState().reset();
});

describe('opening the connection that uses a model', () => {
    it('leaves the window alone when the connection is gone', () => {
        expect(openUsedConnection(useOf('gone', { section: 'headers' }))).toBeUndefined();

        expect(selectOpenResources(shellStore.getState())).toEqual([]);
        expect(connectionsStore.getState().askedSettings).toBeUndefined();
    });

    it('opens it beside when asked', () => {
        connectionsStore.setState({
            connections: [fakeConnection('c1', 'Gateway'), fakeConnection('c2', 'Billing')],
        });
        openUsedConnection(useOf('c1'));
        openUsedConnection(useOf('c2', { aside: true }));

        expect(leavesOf(shellStore.getState().grid)).toHaveLength(2);
    });

    it('opens the tab of the connection that is there and answers its resource', () => {
        connectionsStore.setState({ connections: [fakeConnection('c1', 'Gateway')] });
        const resource = openUsedConnection(useOf('c1'));

        expect(selectOpenResources(shellStore.getState())).toHaveLength(1);
        expect(resource).toContain('c1');
        expect(connectionsStore.getState().askedSettings).toBeUndefined();
    });

    it('asks for the settings section that writes the call', () => {
        connectionsStore.setState({ connections: [fakeConnection('c1', 'Gateway')] });
        openUsedConnection(useOf('c1', { section: 'scripts' }));

        expect(connectionsStore.getState().askedSettings).toEqual({
            connectionId: 'c1',
            section: 'scripts',
            workspaceId: 'events',
        });
    });
});
