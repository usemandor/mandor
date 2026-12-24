import type { InteropDocument, InteropOperation, InteropServer } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { itemKindOfOperation } from '../../../src/asyncapi/import/item-kind-of-operation.js';

function server(name: string, protocol: string): InteropServer {
    return { name, protocol, url: 'a.test', variables: {}, security: [], extras: {} };
}

const OPERATION: InteropOperation = {
    name: 'avisar',
    channel: 'avisos',
    direction: 'outgoing',
    security: [],
    extras: {},
};

/** A document whose one channel names the given servers, or none. */
function documentOf(servers: InteropServer[], named?: string[]): InteropDocument {
    return {
        name: 'Pasarela',
        sourceId: 'abc',
        servers,
        security: {},
        channels: [{ name: 'avisos', address: 'avisos', servers: named, extras: {} }],
        operations: [OPERATION],
        defaultSecurity: [],
        payloadSchemas: {},
        notes: [],
        extras: {},
    };
}

const BOTH = [server('crudo', 'wss'), server('eventos', 'socket.io')];

describe('the kind of message an operation becomes', () => {
    it('is a Socket.IO one when every server of its channel speaks Socket.IO', () => {
        expect(itemKindOfOperation(OPERATION, documentOf(BOTH, ['eventos']))).toBe('socketio');
        expect(itemKindOfOperation(OPERATION, documentOf([server('eventos', 'socketio')]))).toBe(
            'socketio',
        );
    });

    it('is a WebSocket one when the servers are mixed or speak plain WebSocket', () => {
        expect(itemKindOfOperation(OPERATION, documentOf(BOTH))).toBe('message');
        expect(itemKindOfOperation(OPERATION, documentOf(BOTH, ['crudo']))).toBe('message');
    });

    it('is a WebSocket one when there is no server to ask', () => {
        expect(itemKindOfOperation(OPERATION, documentOf([]))).toBe('message');
    });
});
