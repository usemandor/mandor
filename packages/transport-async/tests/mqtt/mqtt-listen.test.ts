import { PassThrough } from 'node:stream';

import { MqttClient } from 'mqtt';
import { describe, expect, it } from 'vitest';

import { KeepaliveExpiredError } from '../../src/client/keepalive-expired-error.js';
import { listenToBroker, type BrokerHearing } from '../../src/mqtt/mqtt-listen.js';

/** The events the library raises, raised by hand. */
function library() {
    const client = new MqttClient(() => new PassThrough(), {
        manualConnect: true,
        keepalive: 60,
    });
    const heard: unknown[] = [];
    const hear = (said: unknown): void => {
        heard.push(said);
    };

    const hearing: BrokerHearing = {
        refused: hear,
        accepted: hear,
        opened: () => {
            hear('opened');
        },
        dismissed: hear,
        answered: hear,
        subscribed: hear,
        published: hear,
        failed: hear,
        closed: () => {
            hear('closed');
        },
    };

    listenToBroker(client, hearing);

    return { client, heard };
}

describe('what is heard of the library', () => {
    it('words a missed beat, keeps a socket error and calls the rest a protocol one', () => {
        const { client, heard } = library();
        const reset = Object.assign(new Error('reset'), { code: 'ECONNRESET' });

        client.emit('error', new Error('Keepalive timeout'));
        client.emit('error', reset);
        client.emit('error', new Error('Invalid header flag bits'));

        expect(heard[0]).toBeInstanceOf(KeepaliveExpiredError);
        expect(heard[1]).toBe(reset);
        expect(heard[2]).toMatchObject({ reason: 'protocol' });
    });

    it('takes the keepalive of the broker over the one asked', () => {
        const { client, heard } = library();

        client.emit('packetreceive', {
            cmd: 'connack',
            sessionPresent: false,
            length: 6,
            reasonCode: 0,
            properties: { serverKeepAlive: 7 },
        });
        client.emit('packetreceive', { cmd: 'pingresp' });

        expect(client.options.keepalive).toBe(7);
        expect(heard).toEqual([false]);
    });

    it('hears a SUBACK as it is read', () => {
        const { client, heard } = library();
        const suback = { cmd: 'suback', messageId: 3, granted: [1] } as const;

        client.emit('packetreceive', { ...suback, granted: [...suback.granted] });

        expect(heard).toEqual([suback]);
    });

    it('says the close after what was already read', async () => {
        const { client, heard } = library();

        client.emit('close');

        expect(heard).toEqual([]);
        await new Promise((resolve) => setImmediate(resolve));
        expect(heard).toEqual(['closed']);
    });
});
