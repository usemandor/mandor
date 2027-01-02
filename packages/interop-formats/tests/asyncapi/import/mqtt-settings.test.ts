import type { InteropServer } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { mqttSettingsOf } from '../../../src/asyncapi/import/mqtt-settings.js';

function server(extras: Record<string, unknown>, protocolVersion?: string): InteropServer {
    return {
        name: 'a',
        url: 'mqtt://a.test',
        protocol: 'mqtt',
        protocolVersion,
        security: [],
        variables: {},
        extras,
    };
}

describe('the settings a server says of its broker', () => {
    it('reads them from the binding of a document Mandor did not write', () => {
        const mqtt = {
            clientId: 'guest',
            cleanSession: true,
            keepAlive: 10,
            maximumPacketSize: 2000,
            lastWill: { topic: 'gone', message: 'bye', qos: 1 },
        };

        expect(mqttSettingsOf(server({ bindings: { mqtt } }, '3.1.1'))).toEqual({
            version: '3.1.1',
            clientId: 'guest',
            cleanStart: true,
            keepaliveSeconds: 10,
            maximumMessageSizeKiB: 2,
            will: { topic: 'gone', payload: 'bye', qos: 1 },
        });
    });

    it('says none when the document says nothing it can hold', () => {
        expect(mqttSettingsOf(server({}, '5'))).toBeUndefined();
        expect(mqttSettingsOf(server({ bindings: { mqtt: { keepAlive: -1 } } }))).toBeUndefined();
    });
});
