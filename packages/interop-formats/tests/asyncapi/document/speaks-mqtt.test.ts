import type { InteropServer } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { speaksMqtt } from '../../../src/asyncapi/document/speaks-mqtt.js';
import { transportOfServer } from '../../../src/asyncapi/document/transport-of-channel.js';

function server(protocol: string): InteropServer {
    return { name: 'a', url: 'a.test', protocol, security: [], variables: {}, extras: {} };
}

describe('a server that is a broker', () => {
    it.each(['mqtt', 'mqtts', 'secure-mqtt', 'mqtt5'])('is told by the protocol %s', (protocol) => {
        expect(speaksMqtt(server(protocol))).toBe(true);
        expect(transportOfServer(server(protocol))).toBe('mqtt');
    });

    it('is not one that speaks a WebSocket', () => {
        expect(speaksMqtt(server('wss'))).toBe(false);
        expect(transportOfServer(server('wss'))).toBe('websocket');
    });
});
