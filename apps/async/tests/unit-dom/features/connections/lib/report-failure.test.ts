import { shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { activityStore } from '../../../../../src/renderer/activity/activity-store.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { connectionOutbound } from '../../../../../src/renderer/features/connections/lib/connection-outbound.js';
import { reportFailure } from '../../../../../src/renderer/features/connections/lib/report-failure.js';
import { fakeConnection } from '../support/fake-connections.js';

function failedRows(): string[] {
    return Object.values(activityStore.getState().entries)
        .flat()
        .flatMap((entry) => (entry.kind === 'connection-fault' ? [entry.detail.code] : []));
}

beforeEach(() => {
    activityStore.getState().reset();
    connectionsStore.getState().reset();
    connectionsStore.getState().upsertConnection(fakeConnection('alpha', 'Gateway'));
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
});

afterEach(() => {
    activityStore.getState().reset();
    shellStore.getState().reset();
});

describe('a send or a request that did not go through', () => {
    it('is a row of its own each time, and leaves why the connection is not open', async () => {
        connectionOutbound().open('alpha');
        connectionsStore.getState().setConnectionError('alpha', 'ws-open-unreachable');

        reportFailure('alpha', { code: 'ws-send-failed' });
        reportFailure('alpha', { code: 'ws-send-failed' });

        await vi.waitFor(() => {
            expect(failedRows()).toEqual(['ws-send-failed', 'ws-send-failed']);
        });
        expect(connectionsStore.getState().faults['alpha']?.code).toBe('ws-open-unreachable');
    });

    it('carries what the connection speaks, as its fault does', () => {
        reportFailure('alpha', { code: 'ws-url-scheme' });
        connectionsStore.getState().setConnectionError('alpha', 'ws-url-scheme');

        const { failure, faults } = connectionsStore.getState();
        const transport = fakeConnection('alpha', 'Gateway').transport;

        expect(failure?.fault.transport).toBe(transport);
        expect(faults['alpha']?.transport).toBe(transport);
    });

    it('is told for the console even with no tab to draw it', () => {
        reportFailure('alpha', { code: 'ws-send-failed', answer: 'QUEUE FULL' });

        expect(connectionsStore.getState().failure).toMatchObject({
            connectionId: 'alpha',
            fault: { code: 'ws-send-failed', answer: 'QUEUE FULL' },
        });
        expect(failedRows()).toEqual([]);
    });
});
