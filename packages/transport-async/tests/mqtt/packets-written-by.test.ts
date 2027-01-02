import { EventEmitter } from 'node:events';

import type { MqttClient, Packet } from 'mqtt';
import { describe, expect, it } from 'vitest';

import { packetsWrittenBy } from '../../src/mqtt/packets-written-by.js';

const PING: Packet = { cmd: 'pingreq' };

function emitter() {
    return new EventEmitter() as EventEmitter & Pick<MqttClient, 'on' | 'off'>;
}

describe('the packets a call to the library writes (packetsWrittenBy)', () => {
    it('are those of the call, and nothing written after it', () => {
        const client = emitter();
        const written = packetsWrittenBy(client, () => {
            client.emit('packetsend', PING);
        });

        client.emit('packetsend', PING);

        expect(written).toEqual([PING]);
    });

    it('stops listening when the call throws', () => {
        const client = emitter();

        expect(() =>
            packetsWrittenBy(client, () => {
                throw new Error('not a topic');
            }),
        ).toThrow('not a topic');
        expect(client.listenerCount('packetsend')).toBe(0);
    });
});
