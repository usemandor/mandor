import { describe, expect, it, vi } from 'vitest';

import type { SocketIoVersion } from '../../src/client/socketio-version.js';
import { rawEngineClients } from '../support/raw-engine-client.js';

/** An attachment as each version frames it: the older engine names the packet in its first byte. */
const ATTACHMENT: Record<SocketIoVersion, Uint8Array> = {
    v4: Uint8Array.of(9),
    v2: Uint8Array.of(4, 9),
};

const connected = rawEngineClients();

describe.each<SocketIoVersion>(['v4', 'v2'])('the numbers a %s server writes', (version) => {
    /** A double rounds a long id and drops the zeros of a price: the timeline must not. */
    it.each([
        [
            '{"id":12345678901234567890,"precio":2.50,"e":1e3}',
            '{"id":12345678901234567890,"precio":2.50,"e":1e3}',
        ],
        ['12345678901234567890', '12345678901234567890'],
        ['2.50', '2.50'],
        ['[-0,0.0000001,[1.0]]', '[-0,0.0000001,[1.0]]'],
        ['{"t":"a,2.50 \\"1.0","n":5}', '{"t":"a,2.50 \\"1.0","n":5}'],
    ])('shows %s as it travelled', async (written, shown) => {
        const { server, seen } = await connected(version);

        server.say(`42["n",${written}]`);

        await vi.waitFor(() => {
            expect(seen.messages).toHaveLength(1);
        });
        expect(seen.messages[0]).toMatchObject({ event: 'n', data: shown });
    });

    it('shows several arguments as they travelled', async () => {
        const { server, seen } = await connected(version);

        server.say('42["n",12345678901234567890,2.50,"2.50"]');

        await vi.waitFor(() => {
            expect(seen.messages).toHaveLength(1);
        });
        expect(seen.messages[0]).toMatchObject({
            data: '[12345678901234567890,2.50,"2.50"]',
            args: 3,
        });
    });

    it('shows an answer to an ack as it travelled', async () => {
        const { client, server, seen } = await connected(version);

        client.send('1', { event: 'q', json: true, ack: { id: 'a1', timeoutMs: 5000 } });
        await vi.waitFor(() => {
            expect(server.heard()).toContain('420["q",1]');
        });
        server.say('430[12345678901234567890,"dos",null]');

        await vi.waitFor(() => {
            expect(seen.messages).toHaveLength(1);
        });
        expect(seen.messages[0]).toMatchObject({
            data: '[12345678901234567890,"dos",null]',
            replyTo: 'a1',
        });
    });

    it('rebuilds a binary event that also carries such a number', async () => {
        const { server, seen } = await connected(version);

        server.say('451-["b",{"f":{"_placeholder":true,"num":0},"n":2.50}]');
        server.say(ATTACHMENT[version]);

        await vi.waitFor(() => {
            expect(seen.messages).toHaveLength(1);
        });
        expect(seen.messages[0]?.data).toBe('{"f":"[binary · 1 bytes]","n":2.50}');
    });
});
