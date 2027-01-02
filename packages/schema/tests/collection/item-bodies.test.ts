import { describe, expect, it } from 'vitest';

import { itemBodyProblem, itemBodySchemas } from '../../src/collection/item-bodies.js';

describe('itemBodyProblem', () => {
    it.each([
        ['request', { method: 'POST', url: 'https://api.test/pets' }],
        ['request', {}],
        [
            'graphql',
            { url: 'https://api.test/graphql', graphql: { query: '{ a }', variables: '' } },
        ],
        ['message', { channel: 'chat', payload: '{}', payloadType: 'json' }],
        ['socketio', { event: 'room:join', payload: '{}', payloadType: 'json' }],
        ['operation', { graphql: { query: 'subscription { tick }', variables: '' } }],
        ['mqtt', { topic: 'sensors/temp', qos: 1, payload: '{}', payloadType: 'json' }],
        ['stomp', { destination: '/queue/orders', payload: '{}', payloadType: 'json' }],
        ['grpc-message', { method: 'e.Echo/Chat', payload: '{}', payloadType: 'json' }],
    ])('has nothing to say of a body of %s that is one', (kind, body) => {
        expect(itemBodyProblem(kind, body)).toBeUndefined();
    });

    it('names the field of a body that is not of its kind, by its path', () => {
        expect(itemBodyProblem('request', { url: 5 })).toMatch(/^body\.url: /u);
        expect(itemBodyProblem('graphql', { graphql: { query: 7 } })).toMatch(
            /^body\.graphql\.query: /u,
        );
        expect(itemBodyProblem('message', { payloadType: 'xml' })).toMatch(/^body\.payloadType: /u);
        expect(itemBodyProblem('operation', { graphql: 'subscription' })).toMatch(
            /^body\.graphql: /u,
        );
    });

    it('reads a request an older release wrote with a GraphQL body as the disk does', () => {
        const old = { url: 'https://api.test', body: { type: 'graphql', query: '{ a }' } };

        expect(itemBodyProblem('request', { ...old, method: 'POST' })).toBeUndefined();
        expect(itemBodyProblem('request', { ...old, method: 'GET' })).toBeUndefined();
        expect(itemBodyProblem('request', { ...old, method: 'POST', url: 5 })).toMatch(
            /^body\.url: /u,
        );
    });

    it('says a kind that no app opens has no body to be right', () => {
        expect(itemBodyProblem('note', {})).toBe(
            'kind: "note" is not a kind of item any app opens',
        );
    });

    it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty'])(
        'does not take %s for a kind, as a property of an object would be',
        (kind) => {
            expect(itemBodyProblem(kind, {})).toMatch(/^kind: /u);
        },
    );

    it('checks a body and leaves it as it was: the writer keeps what it was given', () => {
        const body = { url: 'https://api.test', later: 'a key of a later release' };

        expect(itemBodyProblem('request', body)).toBeUndefined();
        expect(body).toEqual({ url: 'https://api.test', later: 'a key of a later release' });
    });

    it('has a body for each of the eight kinds the apps open, and for no other', () => {
        expect(Object.keys(itemBodySchemas).sort()).toEqual([
            'graphql',
            'grpc',
            'grpc-message',
            'message',
            'mqtt',
            'operation',
            'request',
            'socketio',
            'stomp',
        ]);
    });
});
