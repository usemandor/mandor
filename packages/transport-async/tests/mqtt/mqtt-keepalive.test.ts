import { describe, expect, it, vi } from 'vitest';

import { beatOnSilence } from '../../src/mqtt/mqtt-keepalive.js';

describe('the beat of a connection', () => {
    it('runs out only when nothing arrived since the ping', () => {
        const line = { received: 0 };
        const client = { sendPing: vi.fn(), onKeepaliveTimeout: vi.fn(), reschedulePing: vi.fn() };
        const { sendPing: ping, onKeepaliveTimeout: expire } = client;

        beatOnSilence(client, line);
        client.sendPing();
        line.received = 5;
        client.onKeepaliveTimeout();

        expect(ping).toHaveBeenCalledOnce();
        expect(client.reschedulePing).toHaveBeenCalledWith(true);
        expect(expire).not.toHaveBeenCalled();

        client.sendPing();
        client.onKeepaliveTimeout();

        expect(expire).toHaveBeenCalledOnce();
    });
});
