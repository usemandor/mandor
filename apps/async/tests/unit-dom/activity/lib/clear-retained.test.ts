import { createConnection } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearRetained } from '../../../../src/renderer/activity/lib/clear-retained.js';
import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';

const PLANT = createConnection({
    id: 'plant',
    name: 'Plant',
    transport: 'mqtt',
    url: 'mqtt://127.0.0.1:1883',
});

beforeEach(() => {
    connectionsStore.getState().reset();
    connectionsStore.getState().setHomes('events', [PLANT]);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('letting go of what a broker keeps for a topic (clearRetained)', () => {
    it('publishes an empty retained message to the topic as it is written', async () => {
        const send = vi.spyOn(asyncBridge.ws, 'send');

        await clearRetained('plant', 'a/+/{{site}}');

        expect(send).toHaveBeenCalledExactlyOnceWith({
            connectionId: 'plant',
            delivery: { qos: 1, retain: true },
            event: 'a/+/{{site}}',
            itemPath: null,
            literalEvent: true,
            origin: null,
            template: '',
            workspaceId: 'events',
        });
    });

    it('sends nothing for a connection the window does not know the workspace of', async () => {
        const send = vi.spyOn(asyncBridge.ws, 'send');

        await clearRetained('gone', 'a');

        expect(send).not.toHaveBeenCalled();
    });
});
