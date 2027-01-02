import { describe, expect, it } from 'vitest';

import { openFieldsOf, openParamsOf } from '../../src/connection/open-fields.js';
import { type Connection, parseConnection } from '../../src/index.js';

function connectionOf(changes: Record<string, unknown>): Connection {
    return parseConnection({
        environmentId: null,
        headers: [],
        id: 'orders',
        name: 'Orders',
        transport: 'websocket',
        url: 'ws://localhost:3000',
        ...changes,
    });
}

function line(key: string, value: string, enabled = true) {
    return { enabled, key, value };
}

describe('openFieldsOf', () => {
    it('sends the headers switched on that have a name, and the later of two says it', () => {
        const fields = openFieldsOf(
            connectionOf({
                headers: [
                    line('x-a', '1'),
                    line('x-off', '2', false),
                    line('', '3'),
                    line('x-a', '4'),
                ],
            }),
        );

        expect(fields.template).toEqual({
            headers: { 'x-a': '4' },
            url: 'ws://localhost:3000',
        });
    });

    it('carries the params, the auth and each group the file keeps, and no group it does not', () => {
        const scripts = { onConnect: { enabled: true, source: 'socket.send("hi")' } };
        const fields = openFieldsOf(
            connectionOf({
                auth: { type: 'bearer', token: '{{token}}' },
                params: [line('room', 'a'), line('off', 'b', false)],
                scripts,
                socketio: { namespace: '/chat' },
                transport: 'socketio',
                url: 'http://localhost:3000',
            }),
        );

        expect(fields.template.auth).toEqual({ type: 'bearer', token: '{{token}}' });
        expect(fields.template.params).toEqual([line('room', 'a'), line('off', 'b', false)]);
        expect(fields.socketio).toEqual({ namespace: '/chat' });
        expect(fields.scripts).toEqual(scripts);
        expect(fields).not.toHaveProperty('graphql');
        expect(fields.transport).toBe('socketio');
    });

    it('dials with the options of the connection over the defaults', () => {
        const fields = openFieldsOf(
            connectionOf({
                graphql: { ackTimeoutMs: 100 },
                retry: { enabled: false },
                transport: 'graphql',
            }),
        );

        expect(fields.graphql).toEqual({ ackTimeoutMs: 100 });
        expect(fields.reconnect).toEqual({ baseMs: 0, ceilingMs: 0, maxAttempts: 0, spread: 0 });
        expect(fields.verifyCertificate).toBe(true);
    });

    it('carries what a broker is told and listens to', () => {
        const mqtt = { version: '5' as const, clientId: 'desk' };
        const subscriptions = [{ destination: 'orders/#', enabled: true }];
        const fields = openFieldsOf(
            connectionOf({ mqtt, subscriptions, transport: 'mqtt', url: 'mqtt://localhost:1883' }),
        );
        const stomp = { host: '/shop' };
        const framed = openFieldsOf(connectionOf({ stomp, transport: 'stomp' }));

        expect(fields.mqtt).toEqual(mqtt);
        expect(fields.subscriptions).toEqual(subscriptions);
        expect(framed.stomp).toEqual(stomp);
    });

    it('carries the group of gRPC with what it was dialed with', () => {
        const grpc = { definition: 'echo', deadlineMs: 5_000 };
        const fields = openFieldsOf(
            connectionOf({ grpc, transport: 'grpc', url: 'grpc://localhost:50051' }),
        );

        expect(fields.grpc).toEqual(grpc);
    });
});

describe('openParamsOf', () => {
    it('keeps what each line says and whether it is on', () => {
        expect(openParamsOf([line('a', '1', false)])).toEqual([line('a', '1', false)]);
    });
});

describe('the params of a connection with a name alone', () => {
    it('travel with the mark that leaves their equals sign out', () => {
        const params = [{ bare: true, enabled: true, key: 'wsdl', value: '' }];

        expect(openParamsOf(params)).toEqual(params);
    });
});
