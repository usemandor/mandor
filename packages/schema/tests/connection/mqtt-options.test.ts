import { describe, expect, it } from 'vitest';

import {
    FACTORY_CONNECTION_DEFAULTS,
    parseConnection,
    resolvedMqtt,
    type MqttOptions,
} from '../../src/index.js';
import { DEFAULT_MQTT_OPTIONS, mqttOptionsSchema } from '../../src/connection/mqtt-options.js';

const BROKER = {
    environmentId: null,
    headers: [],
    id: 'home',
    name: 'Home',
    transport: 'mqtt',
    url: 'mqtts://broker.test:8883',
};

const OPTIONS = {
    version: '3.1.1',
    clientId: 'kitchen',
    cleanStart: false,
    sessionExpirySeconds: 3600,
    keepaliveSeconds: 0,
    will: { topic: 'status', payload: 'gone', qos: 1, retain: true, delaySeconds: 5 },
    userProperties: [{ enabled: true, key: 'team', value: 'home' }],
    alpn: ['mqtt'],
    maximumMessageSizeKiB: 64,
    verifyCertificate: false,
} satisfies MqttOptions;

describe('mqttOptionsSchema', () => {
    it('keeps every setting of a broker connection, beside its subscriptions', () => {
        const subscriptions = [{ destination: 'sensors/#', enabled: true }];
        const parsed = parseConnection({ ...BROKER, mqtt: OPTIONS, subscriptions });

        expect(parsed.mqtt).toEqual(OPTIONS);
        expect(parsed.subscriptions).toEqual(subscriptions);
    });

    it.each([
        { keepaliveSeconds: 65_536 },
        { sessionExpirySeconds: -1 },
        { version: '4' },
        { alpn: ['two words'] },
    ])('refuses %j', (options) => {
        expect(mqttOptionsSchema.safeParse(options).success).toBe(false);
    });

    it.each(['mqtt://broker.test', 'ws://broker.test/mqtt', 'wss://broker.test/mqtt'])(
        'dials %s',
        (url) => {
            expect(parseConnection({ ...BROKER, url }).url).toBe(url);
        },
    );

    it('refuses an address no broker is dialed at', () => {
        expect(() => parseConnection({ ...BROKER, url: 'https://broker.test' })).toThrow();
    });
});

describe('resolvedMqtt', () => {
    it('fills what the file left out, its limits with the ones of a websocket', () => {
        const { maximumMessageSizeKiB, verifyCertificate } = FACTORY_CONNECTION_DEFAULTS.websocket;

        expect(resolvedMqtt({})).toEqual({
            ...DEFAULT_MQTT_OPTIONS,
            maximumMessageSizeKiB,
            verifyCertificate,
        });
    });

    it('keeps what the connection decided', () => {
        expect(resolvedMqtt({ mqtt: OPTIONS })).toEqual(OPTIONS);
    });

    it('says no last will without a topic, and no protocol offer without a name', () => {
        const resolved = resolvedMqtt({ mqtt: { will: { topic: '', payload: 'x' }, alpn: [] } });

        expect(resolved).not.toHaveProperty('will');
        expect(resolved).not.toHaveProperty('alpn');
    });
});
