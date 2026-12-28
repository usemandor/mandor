import { describe, expect, it } from 'vitest';

import {
    graphqlFrameText,
    OFFERS,
    readFrame,
    speechOf,
} from '../../src/graphql/graphql-protocol.js';

const MODERN = speechOf('graphql-transport-ws');
const LEGACY = speechOf('graphql-ws');

describe('the protocols a GraphQL socket offers', () => {
    it('offers the modern one first when it is left to the server, and only the pinned one otherwise', () => {
        expect(OFFERS.auto).toEqual(['graphql-transport-ws', 'graphql-ws']);
        expect(OFFERS['graphql-ws']).toEqual(['graphql-ws']);
        expect(OFFERS['graphql-transport-ws']).toEqual(['graphql-transport-ws']);
    });

    /** A server that picks a name nobody knows is spoken to as the modern protocol speaks. */
    it('speaks the modern protocol to a subprotocol it does not know', () => {
        expect(speechOf('')).toBe(MODERN);
        expect(speechOf('graphql-ws')).toBe(LEGACY);
    });
});

describe('writing a frame', () => {
    it('carries its type and leaves out the name and payload it has none of', () => {
        expect(graphqlFrameText('pong')).toBe('{"type":"pong"}');
        expect(graphqlFrameText('complete', 'op-1')).toBe('{"type":"complete","id":"op-1"}');
    });

    it('carries the payload beside the name when there is one', () => {
        expect(graphqlFrameText('subscribe', 'op-1', { query: '{ a }' })).toBe(
            '{"type":"subscribe","id":"op-1","payload":{"query":"{ a }"}}',
        );
    });
});

describe('what each protocol calls the frames it says', () => {
    it('opens an operation with subscribe and stops it with complete in the modern one', () => {
        expect([MODERN.start, MODERN.stop]).toEqual(['subscribe', 'complete']);
        expect(MODERN.ping).toBe('ping');
        expect(MODERN.terminate).toBeUndefined();
        expect(MODERN.answers).toEqual({ ping: { kind: 'pong', type: 'pong' } });
    });

    it('opens an operation with start and stops it with stop in the old one, which ends with a terminate', () => {
        expect([LEGACY.start, LEGACY.stop]).toEqual(['start', 'stop']);
        expect(LEGACY.ping).toBeUndefined();
        expect(LEGACY.terminate).toBe('connection_terminate');
        expect(LEGACY.answers).toEqual({});
    });
});

describe('reading a frame', () => {
    it('names what the modern protocol sends and the operation each one belongs to', () => {
        expect(readFrame(MODERN, '{"type":"connection_ack"}')).toEqual({ kind: 'ack' });
        expect(readFrame(MODERN, '{"type":"ping"}')).toEqual({ kind: 'ping' });
        expect(readFrame(MODERN, '{"type":"pong"}')).toEqual({ kind: 'pong' });
        expect(readFrame(MODERN, '{"type":"next","id":"a","payload":{"data":1}}')).toEqual({
            kind: 'next',
            operationId: 'a',
            payload: { data: 1 },
        });
        expect(readFrame(MODERN, '{"type":"error","id":"a","payload":[{"message":"x"}]}')).toEqual({
            kind: 'error',
            operationId: 'a',
            payload: [{ message: 'x' }],
        });
        expect(readFrame(MODERN, '{"type":"complete","id":"a"}')).toEqual({
            kind: 'complete',
            operationId: 'a',
        });
    });

    it('names what the old protocol sends, data being what the modern one calls next', () => {
        expect(readFrame(LEGACY, '{"type":"connection_ack"}')).toEqual({ kind: 'ack' });
        expect(readFrame(LEGACY, '{"type":"ka"}')).toEqual({ kind: 'keepalive' });
        expect(readFrame(LEGACY, '{"type":"connection_error","payload":"no"}')).toEqual({
            kind: 'connection-error',
            payload: 'no',
        });
        expect(readFrame(LEGACY, '{"type":"data","id":"a","payload":{"data":1}}')).toEqual({
            kind: 'next',
            operationId: 'a',
            payload: { data: 1 },
        });
        expect(readFrame(LEGACY, '{"type":"complete","id":"a"}')).toEqual({
            kind: 'complete',
            operationId: 'a',
        });
    });

    /** A frame the protocol does not say is traffic, not an event: it reaches the timeline as it came. */
    it('names nothing for what is not a frame of the protocol', () => {
        expect(readFrame(MODERN, 'not json')).toBeUndefined();
        expect(readFrame(MODERN, '[1,2]')).toBeUndefined();
        expect(readFrame(MODERN, '{"id":"a"}')).toBeUndefined();
        expect(readFrame(MODERN, '{"type":"ka"}')).toBeUndefined();
        expect(readFrame(LEGACY, '{"type":"ping"}')).toBeUndefined();
    });

    /** The type is the server's word: one that every object has is no frame of the protocol. */
    it.each(['constructor', 'toString', '__proto__'])('names nothing for the type %s', (type) => {
        expect(readFrame(MODERN, `{"type":"${type}"}`)).toBeUndefined();
        expect(readFrame(LEGACY, `{"type":"${type}"}`)).toBeUndefined();
    });

    it('takes a name that is not text as no name', () => {
        expect(readFrame(MODERN, '{"type":"next","id":7}')).toEqual({ kind: 'next' });
    });

    /** No operation of ours has an empty id, and a record that named one did not cross to the window. */
    it('takes an empty name as no name', () => {
        expect(readFrame(MODERN, '{"type":"complete","id":""}')).toEqual({ kind: 'complete' });
    });
});
