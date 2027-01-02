import { afterEach, describe, expect, it } from 'vitest';

import type { MqttSettings, MqttVersion } from '../../src/mqtt/mqtt-settings.js';
import { startBroker, type BrokerOptions } from '../support/mqtt-broker.js';
import { packetOf, watchMqtt } from '../support/mqtt-watch.js';

const closers: (() => unknown)[] = [];

/** The CONNECT the broker received for these settings. */
async function connectOf(mqtt: MqttSettings, transport: BrokerOptions['transport'] = 'tcp') {
    const server = await startBroker({ transport });
    const watch = watchMqtt(server.url, { mqtt });

    closers.push(
        () => server.close(),
        () => {
            watch.client.dispose();
        },
    );
    watch.client.open();
    await watch.opened;

    return packetOf(() => server.peers[0], 'connect');
}

afterEach(async () => {
    for (const close of closers.splice(0).reverse()) {
        await close();
    }
});

describe('a password with no user name', () => {
    it.each(['tcp', 'ws'] as const)('goes alone in an MQTT 5 CONNECT over %s', async (over) => {
        const connect = await connectOf({ password: 'token' }, over);

        expect(connect.username).toBeUndefined();
        expect(connect.password?.toString()).toBe('token');
        expect(connect.clientId).toBe('');
    });

    /** A long token takes a two byte length, in the packet and in the password. */
    it('goes alone when it is long, beside a will and a client id', async () => {
        const password = 'é'.repeat(20_000);
        const connect = await connectOf({
            username: '',
            password,
            clientId: 'device',
            will: { topic: 'gone', message: 'bye' },
        });

        expect(connect.username).toBeUndefined();
        expect(connect.password?.toString()).toBe(password);
        expect(connect).toMatchObject({ clientId: 'device', will: { topic: 'gone', qos: 0 } });
    });

    it('is refused for MQTT 3.1.1 before anything is dialed', () => {
        const watch = watchMqtt('mqtt://127.0.0.1:1', {
            mqtt: { version: '3.1.1', password: 'token' },
        });

        expect(() => {
            watch.client.open();
        }).toThrow(expect.objectContaining({ reason: 'password-without-username' }));
        expect(watch.client.state).toBe('idle');
        expect(watch.states).toEqual([]);
    });
});

describe('the delay of a last will', () => {
    const will = { topic: 'gone', message: 'bye', delaySeconds: 30 };

    it('travels with the will of MQTT 5', async () => {
        const connect = await connectOf({ will });

        expect(connect.will?.properties).toEqual({ willDelayInterval: 30 });
    });

    it('is no part of MQTT 3.1.1', async () => {
        const connect = await connectOf({ version: '3.1.1', will });

        expect(connect.will?.properties).toBeUndefined();
    });
});

describe('what no CONNECT can say', () => {
    it.each<[string, MqttSettings]>([
        ['client-id-required', { cleanSession: false }],
        ['client-id-required', { cleanSession: false, clientId: '' }],
        ['keepalive', { keepaliveSeconds: -1 }],
        ['keepalive', { keepaliveSeconds: 1.5 }],
        ['keepalive', { keepaliveSeconds: 65_536 }],
        ['will-topic', { will: { topic: '', message: 'x' } }],
        ['will-topic', { will: { topic: 'a/#', message: 'x' } }],
    ])('refuses to dial: %s in %j', (reason, mqtt) => {
        const watch = watchMqtt('mqtt://127.0.0.1:1', { mqtt });

        expect(() => {
            watch.client.open();
        }).toThrow(expect.objectContaining({ name: 'MqttUnsendableError', reason }));
        expect(watch.states).toEqual([]);
    });
});

describe.each<MqttVersion>(['3.1.1', '5'])(
    'the CONNECT of MQTT %s with no keepalive',
    (version) => {
        it('asks for none and says none', async () => {
            const connect = await connectOf({ version, keepaliveSeconds: 0 });

            expect(connect.keepalive).toBe(0);
        });
    },
);

describe('what only MQTT 5 says in a CONNECT', () => {
    const asked: MqttSettings = {
        sessionExpirySeconds: 120,
        userProperties: [
            ['k', '1'],
            ['k', '2'],
            ['j', '3'],
        ],
    };

    it('sends the session expiry and the user properties', async () => {
        const connect = await connectOf(asked);

        expect(connect.properties).toMatchObject({
            sessionExpiryInterval: 120,
            userProperties: { k: ['1', '2'], j: '3' },
        });
    });

    it('sends neither over MQTT 3.1.1', async () => {
        const connect = await connectOf({ ...asked, version: '3.1.1' });

        expect(connect.properties).toBeUndefined();
    });

    it('sends no properties when none is set', async () => {
        const connect = await connectOf({ userProperties: [] });

        expect(connect.properties).toBeUndefined();
    });
});
