import { leavesOf } from '@mandor/ipc';
import { selectOpenResources, shellStore } from '@mandor/shell';
import { afterEach, describe, expect, it } from 'vitest';

import { openUsedConnection } from '../../../src/renderer/app/open-used-connection.js';
import { connectionsStore } from '../../../src/renderer/features/connections/index.js';
import { fakeConnection } from '../features/connections/support/fake-connections.js';

afterEach(() => {
    connectionsStore.setState({ connections: [] });
    shellStore.getState().reset();
});

describe('opening the connection that uses a model', () => {
    it('leaves the window alone when the connection is gone', () => {
        openUsedConnection('events', 'gone');

        expect(selectOpenResources(shellStore.getState())).toEqual([]);
    });

    it('opens it beside when asked', () => {
        connectionsStore.setState({
            connections: [fakeConnection('c1', 'Gateway'), fakeConnection('c2', 'Billing')],
        });
        openUsedConnection('events', 'c1');
        openUsedConnection('events', 'c2', true);

        expect(leavesOf(shellStore.getState().grid)).toHaveLength(2);
    });

    it('opens the tab of the connection that is there', () => {
        connectionsStore.setState({ connections: [fakeConnection('c1', 'Gateway')] });
        openUsedConnection('events', 'c1');

        expect(selectOpenResources(shellStore.getState())).toHaveLength(1);
    });
});
