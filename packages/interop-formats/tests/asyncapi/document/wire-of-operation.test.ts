import type { InteropDocument, InteropOperation, InteropServer } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { wireOfOperation } from '../../../src/asyncapi/document/wire-of-operation.js';

const MESSAGE = { name: 'unirse', examples: [], extras: {} };

function operation(overrides: Partial<InteropOperation> = {}): InteropOperation {
    return {
        name: 'entrarEnSala',
        channel: 'sala',
        direction: 'outgoing',
        security: [],
        extras: {},
        ...overrides,
    };
}

/** A document with one channel at the given address and one server that speaks the given protocol. */
function documentOf(
    protocol: string,
    address: string,
): Pick<InteropDocument, 'channels' | 'servers'> {
    const server: InteropServer = {
        name: 'unico',
        protocol,
        url: 'a.test',
        variables: {},
        security: [],
        extras: {},
    };

    return { channels: [{ name: 'sala', address, extras: {} }], servers: [server] };
}

describe('how an operation travels', () => {
    it('is what its channel is offered on when the operation says nothing', () => {
        expect(wireOfOperation(operation(), documentOf('wss', '/sala'))).toEqual({
            transport: 'websocket',
        });
        expect(wireOfOperation(operation(), documentOf('socket.io', 'sala'))).toEqual({
            transport: 'socketio',
        });
    });

    it('is the event of its message when a Socket.IO channel is a namespace', () => {
        const chat = documentOf('socket.io', '/chat');

        expect(wireOfOperation(operation({ message: MESSAGE }), chat)).toEqual({
            event: 'unirse',
            transport: 'socketio',
        });
        expect(wireOfOperation(operation(), chat)).toMatchObject({ event: 'entrarEnSala' });
    });

    it('is what the operation says, and then a path is the event itself', () => {
        const said = operation({ message: MESSAGE, transport: 'socketio' });

        expect(wireOfOperation(said, documentOf('socket.io', '/chat'))).toEqual({
            transport: 'socketio',
        });
    });

    it('takes the name of a channel the document does not describe for its address', () => {
        const lost = operation({ channel: '/perdido' });

        expect(wireOfOperation(lost, documentOf('socket.io', 'sala'))).toMatchObject({
            event: 'entrarEnSala',
        });
    });
});
