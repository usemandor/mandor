import { degradation, importResourceSchema } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { websocketResourceOf } from '../../../src/insomnia/import/websocket-connection.js';
import { resourceAt, resourcesOfFixture } from '../support/resources.js';
import { rowOf, websocketNode } from '../support/trees.js';

describe('websocketResourceOf', () => {
    it('makes a connection of the address, the headers and the query', () => {
        const resource = websocketResourceOf(
            websocketNode({
                headers: [rowOf('duration', '5'), rowOf('x-off', '1', { disabled: true })],
                parameters: [rowOf('room', '1')],
                description: 'Lobby',
            }),
            'workspace:wrk_1',
            'chat',
        );

        expect(importResourceSchema.safeParse(resource).success).toBe(true);
        expect(resource).toMatchObject({
            place: 'connection',
            route: 'chat',
            origin: { kind: 'insomnia', sourceId: 'workspace:wrk_1' },
            fields: {
                name: 'Chat',
                url: 'ws://localhost:4010/chat',
                transport: 'websocket',
                headers: [
                    { key: 'duration', value: '5', enabled: true },
                    { key: 'x-off', value: '1', enabled: false },
                ],
                params: [{ key: 'room', value: '1', enabled: true }],
                description: 'Lobby',
            },
            degradations: [],
        });
    });

    it('sends a path parameter in the url, since a connection has no place for its value', () => {
        const resource = websocketResourceOf(
            websocketNode({
                url: 'ws://localhost:4010/chat/:id',
                pathParameters: [rowOf('id', '1234')],
            }),
            'workspace:wrk_1',
            'chat',
        );

        expect(resource.fields['url']).toBe('ws://localhost:4010/chat/1234');
    });

    function dialed(url: string, pathParameters: ReturnType<typeof rowOf>[]): unknown {
        const socket = websocketNode({ url, pathParameters });

        return websocketResourceOf(socket, 'workspace:wrk_1', 'chat').fields['url'];
    }

    it.each([
        ['what would end the segment', 'a/b?c#d', 'a%2Fb%3Fc%23d'],
        ['an escape, which is encoded again', 'a%20b', 'a%2520b'],
        ['a space', 'a b', 'a%20b'],
        [
            'around a reference and a tag, kept',
            'x/{{ _.y }}/{% cookie %}',
            'x%2F{{y}}%2F{% cookie %}',
        ],
        ['half a character, which no url holds', 'a\uD800', 'a%EF%BF%BD'],
    ])('encodes a path value as Insomnia sends it: %s', (_case, value, sent) => {
        expect(dialed('ws://h.test/:id', [rowOf('id', value)])).toBe(`ws://h.test/${sent}`);
    });

    it('fills each name once, whatever a value says', () => {
        const url = dialed('ws://h.test/:a/:b', [rowOf('a', '{b}'), rowOf('b', 'x')]);

        expect(url).toBe('ws://h.test/%7Bb%7D/x');
    });

    it('leaves a name with no value, and braces that are no name, as Insomnia sends them', () => {
        const url = dialed('ws://h.test/{id}/:id/:empty/:other', [
            rowOf('id', '1'),
            rowOf('empty', ''),
        ]);

        expect(url).toBe('ws://h.test/{id}/1/:empty/:other');
    });

    it('reads the references to the variables the way Mandor writes them', () => {
        const resource = websocketResourceOf(
            websocketNode({
                url: 'wss://{{ _.host }}/chat',
                authentication: { type: 'bearer', token: '{{ _.token }}' },
            }),
            'workspace:wrk_1',
            'chat',
        );

        expect(resource.fields).toMatchObject({
            url: 'wss://{{host}}/chat',
            auth: { type: 'bearer', token: '{{token}}' },
        });
        expect(resource.degradations).toEqual([]);
    });

    it('takes a secret written in the document as it came', () => {
        const resource = websocketResourceOf(
            websocketNode({ authentication: { type: 'bearer', token: 'cool-token' } }),
            'workspace:wrk_1',
            'chat',
        );

        expect(resource.degradations).toEqual([]);
    });

    it('says a template of Insomnia it cannot run, since it would stay as text', () => {
        const resource = websocketResourceOf(
            websocketNode({ url: 'ws://localhost/{% cookie %}' }),
            'workspace:wrk_1',
            'chat',
        );

        expect(resource.degradations).toEqual(
            expect.arrayContaining([
                degradation('templateUnsupported', { template: '{% cookie %}' }),
            ]),
        );
    });
});

describe('the WebSocket requests of an Insomnia file', () => {
    it('enter as connections on the id of their name, the collection beside them', async () => {
        const resources = await resourcesOfFixture('websockets-v5.yaml');
        const connections = resources.filter((each) => each.place === 'connection');

        expect(connections.map((each) => each.route)).toEqual([
            'localhost-4010',
            'basic-auth',
            'bearer',
            'redirect',
            'delay',
            'path-param',
        ]);
        expect(resourceAt(resources, 'collection', 'websockets').name).toBe('WebSockets');
        expect(resourceAt(resources, 'connection', 'path-param').fields['url']).toBe(
            'ws://localhost:4010/chat/1234',
        );
    });

    it('takes the credentials the file wrote in plain text as they came', async () => {
        const resources = await resourcesOfFixture('websockets-v5.yaml');
        const connections = resources.filter((each) => each.place === 'connection');

        expect(connections.flatMap((each) => each.degradations)).toEqual([]);
        expect(resourceAt(resources, 'connection', 'bearer').fields['auth']).toMatchObject({
            type: 'bearer',
        });
        expect(resourceAt(resources, 'connection', 'bearer').fields['auth']).not.toMatchObject({
            token: '',
        });
    });

    it('finds a WebSocket request inside a folder and carries what the handshake sends', async () => {
        const resources = await resourcesOfFixture('websockets-v4.json');
        const routes = resources
            .filter((each) => each.place === 'connection')
            .map((each) => each.route);

        expect(routes).toEqual(['lobby', 'room']);
        expect(resourceAt(resources, 'connection', 'lobby').fields).toMatchObject({
            headers: [{ key: 'x-token', value: '{{token}}', enabled: false }],
            websocket: { subprotocols: ['chat', 'superchat'] },
            auth: { type: 'bearer', token: '{{token}}' },
        });
    });

    it('says on the collection the Socket.IO request it leaves out', async () => {
        const resources = await resourcesOfFixture('websockets-v4.json');

        expect(resourceAt(resources, 'collection', 'chat').degradations).toEqual([
            degradation('kindLeftOut', { kind: 'socketio request', name: 'Events' }),
        ]);
    });
});

describe('websocketResourceOf: what a row says of itself', () => {
    it('keeps the description of each header and each parameter', () => {
        const resource = websocketResourceOf(
            websocketNode({
                headers: [rowOf('duration', '5', { description: 'Cuánto' })],
                parameters: [rowOf('room', '1', { description: 'Cuál' })],
            }),
            'workspace:wrk_1',
            'chat',
        );

        expect(resource.fields).toMatchObject({
            headers: [{ key: 'duration', value: '5', enabled: true, description: 'Cuánto' }],
            params: [{ key: 'room', value: '1', enabled: true, description: 'Cuál' }],
        });
    });

    it('writes the `+` of a param as the `%2B` Insomnia sends', () => {
        const resource = websocketResourceOf(
            websocketNode({ parameters: [rowOf('room', 'a+b')] }),
            'workspace:wrk_1',
            'chat',
        );

        expect(resource.fields['params']).toMatchObject([{ key: 'room', value: 'a%2Bb' }]);
    });
});
