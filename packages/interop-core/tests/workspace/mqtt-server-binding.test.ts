import { describe, expect, it } from 'vitest';

import { mqttServerOf } from '../../src/workspace/mqtt-server-binding.js';

describe('what a server says of an MQTT connection', () => {
    it('says the version alone of a connection with nothing set', () => {
        expect(mqttServerOf({ transport: 'mqtt' })).toEqual({ protocolVersion: '5', extras: {} });
    });

    it('says the CONNECT under the names of the binding', () => {
        const mqtt = {
            version: '3.1.1' as const,
            clientId: '',
            maximumMessageSizeKiB: 2,
            will: { topic: 'gone', payload: 'bye' },
        };

        expect(mqttServerOf({ transport: 'mqtt', mqtt })).toEqual({
            protocolVersion: '3.1.1',
            extras: {
                bindings: {
                    mqtt: {
                        maximumPacketSize: 2048,
                        lastWill: { topic: 'gone', message: 'bye' },
                        bindingVersion: '0.2.0',
                    },
                },
            },
        });
    });

    it('says nothing of a connection of another transport', () => {
        expect(mqttServerOf({ transport: 'websocket' })).toEqual({ extras: {} });
    });
});
