import { describe, expect, it } from 'vitest';

import {
    besideKindOf,
    connectionKindOf,
    itemKindOf,
    unwrittenReasonOf,
} from '../../src/workspace/outline-kind.js';

describe('connectionKindOf', () => {
    it('tells Socket.IO from the connections that speak plain WebSocket', () => {
        expect(connectionKindOf('websocket')).toBe('connection');
        expect(connectionKindOf('socketio')).toBe('socketio');
    });

    it('tells a GraphQL connection from the plain ones', () => {
        expect(connectionKindOf('graphql')).toBe('graphql');
    });
});

describe('itemKindOf', () => {
    it('knows requests, messages and operations and calls any other item other', () => {
        const item = (kind: string) => ({ kind, name: 'x', tags: [], body: {} });

        expect(
            ['request', 'message', 'socketio', 'operation', 'raro'].map((kind) =>
                itemKindOf(item(kind)),
            ),
        ).toEqual(['request', 'message', 'socketioMessage', 'operation', 'other']);
    });
});

describe('unwrittenReasonOf', () => {
    it('gives the reason the format has for the kind', () => {
        expect(unwrittenReasonOf('request', { request: 'messagesNotHttp' })).toBe(
            'messagesNotHttp',
        );
    });

    it('lets Socket.IO fall back to the reason of connections when the format names none for it', () => {
        expect(unwrittenReasonOf('socketio', { connection: 'noConnections' })).toBe(
            'noConnections',
        );
        expect(
            unwrittenReasonOf('socketio', { socketio: 'noSocketio', connection: 'noConnections' }),
        ).toBe('noSocketio');
    });

    it('says of a Socket.IO message what the format says of messages, unless it names its own', () => {
        expect(unwrittenReasonOf('socketioMessage', { message: 'messagesNotHttp' })).toBe(
            'messagesNotHttp',
        );
        expect(
            unwrittenReasonOf('socketioMessage', {
                socketioMessage: 'noSocketio',
                message: 'messagesNotHttp',
            }),
        ).toBe('noSocketio');
    });

    it('lets a GraphQL connection and an operation fall back to what the format says of their kin', () => {
        expect(unwrittenReasonOf('graphql', { connection: 'noConnections' })).toBe('noConnections');
        expect(unwrittenReasonOf('operation', { message: 'messagesNotHttp' })).toBe(
            'messagesNotHttp',
        );
        expect(
            unwrittenReasonOf('graphql', {
                graphql: 'noGraphqlSockets',
                connection: 'noConnections',
            }),
        ).toBe('noGraphqlSockets');
        expect(
            unwrittenReasonOf('operation', {
                operation: 'noGraphqlOperations',
                message: 'messagesNotHttp',
            }),
        ).toBe('noGraphqlOperations');
    });

    it('has no reason for a kind the format writes', () => {
        expect(unwrittenReasonOf('request', {})).toBeUndefined();
        expect(unwrittenReasonOf('socketio', {})).toBeUndefined();
    });
});

describe('the kinds of gRPC', () => {
    it('tells a connection and its message from the call a request of Request is', () => {
        const item = (kind: string) => ({ kind, name: 'x', tags: [], body: {} });

        expect(connectionKindOf('grpc')).toBe('grpcConnection');
        expect(itemKindOf(item('grpc-message'))).toBe('grpcMessage');
        expect(itemKindOf(item('grpc'))).toBe('grpc');
        expect(besideKindOf('grpcConnection')).toBe('connection');
    });

    it('lets a format that says nothing of them answer as for any connection and message', () => {
        expect(unwrittenReasonOf('grpcConnection', { connection: 'noConnections' })).toBe(
            'noConnections',
        );
        expect(unwrittenReasonOf('grpcMessage', { message: 'messagesNotHttp' })).toBe(
            'messagesNotHttp',
        );
        expect(unwrittenReasonOf('grpcConnection', { grpc: 'noGrpc' })).toBeUndefined();
    });
});

describe('what may go along with a collection', () => {
    it('is an environment, a doc or a connection, whatever its transport', () => {
        expect(besideKindOf('environment')).toBe('environment');
        expect(besideKindOf('doc')).toBe('doc');
        expect(besideKindOf('connection')).toBe('connection');
        expect(besideKindOf('socketio')).toBe('connection');
        expect(besideKindOf('graphql')).toBe('connection');
        expect(besideKindOf('request')).toBeUndefined();
    });
});
