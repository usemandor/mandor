import { describe, expect, it } from 'vitest';

import { openGrpcChannel } from '../../src/channel/open-grpc-channel.js';
import { loadReflectionContract } from '../../src/reflection/load-reflection-contract.js';
import { startReflectionServer } from '../support/reflection-server.js';
import { startRelay } from '../support/relay.js';
import { started } from '../support/started.js';

describe('a reflection over an open channel', () => {
    it('asks on that connection, dialling no other', async () => {
        const server = await started(startReflectionServer());
        const relay = await started(startRelay(server.port));
        const channel = await openGrpcChannel(
            { url: relay.url, metadata: [{ key: 'who', value: 'channel' }] },
            () => undefined,
        );

        try {
            const { contract } = await loadReflectionContract({ url: relay.url, channel });

            expect(contract.services.map((service) => service.name)).toContain('shop.Shop');
            expect(relay.closed()).toEqual([false]);
            expect(server.metadata[0]?.get('who')).toEqual(['channel']);
        } finally {
            await channel.close();
        }
    });
});
