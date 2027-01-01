import { describe, expect, it } from 'vitest';

import { confirming } from '../support/stomp-bench.js';
import { startStompServer } from '../support/stomp-server.js';
import { alive, left } from '../support/left-alive.js';
import { watchManager } from '../support/manager-watch.js';
import { waitFor } from '../support/wait-for.js';

describe('ten STOMP connections of a manager', () => {
    it('leave nothing alive once they are closed', async () => {
        const server = await startStompServer('tcp', confirming());

        try {
            const before = alive().length;
            const { manager } = watchManager();
            const ids = Array.from({ length: 10 }, (_, index) => `broker-${String(index)}`);
            const subscriptions = [{ destination: '/queue/a' }];
            const opening = { subscriptions, transport: 'stomp' as const, url: server.url };

            await Promise.all(
                ids.map((connectionId) => manager.open({ connectionId, ...opening })),
            );
            await Promise.all(ids.map((connectionId) => manager.close({ connectionId })));

            await waitFor(() => {
                expect(server.gone()).toBe(ids.length);
            });
            expect((await left(before)).length).toBeLessThanOrEqual(before);
        } finally {
            await server.close();
        }
    });
});
