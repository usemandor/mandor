import { envStore } from '@mandor/env';
import { beforeEach, describe, expect, it } from 'vitest';

import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { dialedTargetOf } from '../../../../../src/renderer/features/connections/lib/dialed-target.js';
import { socketEnvironmentId } from '../../../../../src/renderer/features/connections/lib/socket-environment-id.js';
import { fakeConnection } from '../support/fake-connections.js';

const CONNECTION = fakeConnection('alpha', 'Gateway');

beforeEach(() => {
    connectionsStore.getState().reset();
    envStore.getState().reset();
    envStore.setState({ activeEnvironmentIds: { events: 'dev' } });
});

describe('the environment a socket resolves with', () => {
    it('is the one it was dialed with, none included, whatever rules now', () => {
        connectionsStore.getState().setDialed('alpha', dialedTargetOf(CONNECTION, 'prod'));

        expect(socketEnvironmentId('events', CONNECTION)).toBe('prod');

        connectionsStore.getState().setDialed('alpha', dialedTargetOf(CONNECTION, null));

        expect(socketEnvironmentId('events', CONNECTION)).toBeNull();
    });

    it('is the one that rules the connection while it has not been dialed', () => {
        expect(socketEnvironmentId('events', CONNECTION)).toBe('dev');
    });
});
