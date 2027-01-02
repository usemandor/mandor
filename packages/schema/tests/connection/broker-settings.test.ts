import { describe, expect, it } from 'vitest';

import { resolvedMqtt, resolvedStomp } from '../../src/connection/broker-settings.js';
import { FACTORY_CONNECTION_DEFAULTS } from '../../src/connection/connection-settings.js';
import { DEFAULT_MQTT_OPTIONS, type MqttOptions } from '../../src/connection/mqtt-options.js';
import { DEFAULT_STOMP_OPTIONS, type StompOptions } from '../../src/connection/stomp-options.js';

const MQTT = {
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

const STOMP = {
    version: '1.1',
    host: 'shop',
    connectHeaders: [{ enabled: true, key: 'client-id', value: 'kitchen' }],
    heartbeatOutMs: 0,
    heartbeatInMs: 5_000,
    maximumMessageSizeKiB: 64,
    verifyCertificate: false,
} satisfies StompOptions;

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
        expect(resolvedMqtt({ mqtt: MQTT })).toEqual(MQTT);
    });

    it('says no last will without a topic, and no protocol offer without a name', () => {
        const resolved = resolvedMqtt({ mqtt: { will: { topic: '', payload: 'x' }, alpn: [] } });

        expect(resolved).not.toHaveProperty('will');
        expect(resolved).not.toHaveProperty('alpn');
    });
});

describe('resolvedStomp', () => {
    it('fills what the file left out, its limits with the ones of a websocket', () => {
        const { maximumMessageSizeKiB, verifyCertificate } = FACTORY_CONNECTION_DEFAULTS.websocket;

        expect(resolvedStomp({})).toEqual({
            ...DEFAULT_STOMP_OPTIONS,
            maximumMessageSizeKiB,
            verifyCertificate,
        });
    });

    it('keeps what the connection decided', () => {
        expect(resolvedStomp({ stomp: STOMP })).toEqual(STOMP);
    });
});
