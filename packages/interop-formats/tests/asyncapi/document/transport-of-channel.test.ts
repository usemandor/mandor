import type { InteropServer } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { transportOfChannel } from '../../../src/asyncapi/document/transport-of-channel.js';

function server(name: string, protocol: string): InteropServer {
    return { name, protocol, url: 'a.test', variables: {}, security: [], extras: {} };
}

/** What a document whose one channel names the given servers, or none, sends it by. */
function transportOf(servers: InteropServer[], named?: string[]): string {
    const channels = [{ name: 'avisos', address: 'avisos', servers: named, extras: {} }];

    return transportOfChannel({ channels, servers }, 'avisos');
}

const BOTH = [server('crudo', 'wss'), server('eventos', 'socket.io')];

describe('the transport the servers of a channel say', () => {
    it('is Socket.IO when every server of the channel speaks it', () => {
        expect(transportOf(BOTH, ['eventos'])).toBe('socketio');
        expect(transportOf([server('eventos', 'socketio')])).toBe('socketio');
    });

    it('is WebSocket when the servers are mixed or speak plain WebSocket', () => {
        expect(transportOf(BOTH)).toBe('websocket');
        expect(transportOf(BOTH, ['crudo'])).toBe('websocket');
    });

    it('is WebSocket when there is no server to ask', () => {
        expect(transportOf([])).toBe('websocket');
        expect(transportOf(BOTH, ['borrado'])).toBe('websocket');
    });
});
