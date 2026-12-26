import type { InteropDocument, InteropOperation, InteropServer } from '@mandor/interop-core';
import type { ConnectionTransport } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { transportBeside, transportSaid } from '../../../src/asyncapi/document/transport-beside.js';

function sentBy(transport: ConnectionTransport | undefined): InteropOperation {
    return {
        name: 'avisar',
        channel: 'avisos',
        direction: 'outgoing',
        transport,
        security: [],
        extras: {},
    };
}

/** A document with one channel at the given address, served by the given protocols. */
function documentOf(
    protocols: string[],
    address = 'avisos',
): Pick<InteropDocument, 'channels' | 'servers'> {
    const servers: InteropServer[] = protocols.map((protocol) => ({
        name: protocol,
        protocol,
        url: 'a.test',
        variables: {},
        security: [],
        extras: {},
    }));

    return { channels: [{ name: 'avisos', address, extras: {} }], servers };
}

describe('the transport an operation says beside the format', () => {
    it('is none when the servers of the channel already say it', () => {
        expect(transportBeside(sentBy('socketio'), documentOf(['socket.io']))).toEqual({});
        expect(transportBeside(sentBy('websocket'), documentOf(['wss']))).toEqual({});
        expect(transportBeside(sentBy(undefined), documentOf(['wss']))).toEqual({});
    });

    it('is written when a reader would take the message for the other kind', () => {
        const socketio = { 'x-mandor-transport': 'socketio' };

        expect(transportBeside(sentBy('socketio'), documentOf([]))).toEqual(socketio);
        expect(transportBeside(sentBy('socketio'), documentOf(['wss', 'socket.io']))).toEqual(
            socketio,
        );
        expect(transportBeside(sentBy('websocket'), documentOf(['socket.io']))).toEqual({
            'x-mandor-transport': 'websocket',
        });
    });

    it('is written when a reader would take the event for a namespace', () => {
        const rooted = documentOf(['socket.io'], '/avisos');

        expect(transportBeside(sentBy('socketio'), rooted)).toEqual({
            'x-mandor-transport': 'socketio',
        });
    });

    it('is read back, and any word that sends no message says nothing', () => {
        expect(transportSaid({ 'x-mandor-transport': 'socketio' })).toBe('socketio');
        expect(transportSaid({ 'x-mandor-transport': 'graphql' })).toBeUndefined();
        expect(transportSaid({})).toBeUndefined();
        expect(transportSaid(undefined)).toBeUndefined();
    });
});
