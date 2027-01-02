import { readConnection } from '@mandor/store-fs';
import { expect, it } from 'vitest';
import { z } from 'zod';

import { committedFixtures } from '../support/committed-fixture.js';
import { startMcpSession } from '../support/mcp-session.js';

const WRITTEN = z.object({ id: z.string(), hash: z.string() });

const committed = committedFixtures('realtime');

it('completes an address sent with no scheme as the app does, by the type the connection has', async () => {
    const fixture = await committed();
    const session = await startMcpSession(fixture.appData);
    const addressOf = async (id: string) =>
        (await readConnection(fixture.realtimeRoot, 'chat', id.replace('chat/', ''))).url;

    try {
        const { id, hash } = await session.json(
            'create_connection',
            { workspace: 'Chat', name: 'Plant', transport: 'mqtt', url: 'localhost:1883' },
            WRITTEN,
        );

        expect(await addressOf(id)).toBe('mqtt://localhost:1883');

        await session.json(
            'update_connection',
            { id, expectedHash: hash, url: 'MQTTS://plant.test' },
            WRITTEN,
        );

        expect(await addressOf(id)).toBe('mqtts://plant.test');
    } finally {
        await session.close();
        await fixture.stop();
    }
});
