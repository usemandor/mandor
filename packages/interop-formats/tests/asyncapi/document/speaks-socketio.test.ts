import type { InteropServer } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { speaksSocketIo } from '../../../src/asyncapi/document/speaks-socketio.js';

function server(protocol: string, extras: Record<string, unknown> = {}): InteropServer {
    return { name: 'uno', protocol, url: 'a.test', variables: {}, security: [], extras };
}

describe('whether a server speaks Socket.IO', () => {
    it('says so of one whose protocol names it', () => {
        expect(['socket.io', 'socketio'].map((each) => speaksSocketIo(server(each)))).toEqual([
            true,
            true,
        ]);
    });

    it('says so of one whose WebSocket binding declares it', () => {
        const declared = { bindings: { ws: { 'x-socketio': true } } };

        expect(speaksSocketIo(server('wss', declared))).toBe(true);
    });

    it('says no of a plain one, whatever its bindings hold', () => {
        expect(speaksSocketIo(server('wss'))).toBe(false);
        expect(speaksSocketIo(server('ws', { bindings: { ws: null } }))).toBe(false);
        expect(speaksSocketIo(server('ws', { bindings: { amqp: {} } }))).toBe(false);
    });
});
