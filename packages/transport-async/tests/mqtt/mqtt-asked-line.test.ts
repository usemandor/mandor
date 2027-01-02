import { EventEmitter } from 'node:events';

import { describe, expect, it, vi } from 'vitest';

import { mqttAskedLine } from '../../src/mqtt/mqtt-asked-line.js';

describe('an MQTT connection as a check asks it', () => {
    it('asks with a PINGREQ, which any packet of the broker answers', () => {
        const client = Object.assign(new EventEmitter(), { sendPing: vi.fn() });
        const answered = vi.fn();
        const asked = mqttAskedLine({ client, line: { received: 4 } });

        asked.ping(answered);
        client.emit('packetreceive', { cmd: 'publish' });

        expect(client.sendPing).toHaveBeenCalledOnce();
        expect(answered).toHaveBeenCalledOnce();
        expect(asked.received()).toBe(4);
    });
});
