import type { Connection } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { serverOfConnection } from '../../src/workspace/servers-of-connections.js';

function connection(overrides: Partial<Connection> = {}): Connection {
    return {
        id: 'pasarela',
        name: 'pasarela',
        transport: 'websocket',
        url: 'wss://pasarela.ejemplo.com/v1',
        headers: [],
        environmentId: null,
        ...overrides,
    };
}

describe('one connection as the server it dials', () => {
    it('speaks the url it dials and the protocol its transport says', () => {
        expect(serverOfConnection(connection(), [])).toEqual({
            name: 'pasarela',
            url: 'wss://pasarela.ejemplo.com/v1',
            protocol: 'wss',
            security: [],
            variables: {},
            extras: {},
        });
    });

    it('names the protocol a socket.io dials, and the scheme of a plain websocket', () => {
        expect(
            serverOfConnection(
                connection({ transport: 'socketio', url: 'https://tienda.ejemplo.com' }),
                [],
            ).protocol,
        ).toBe('socket.io');
        expect(serverOfConnection(connection({ url: 'ws://a.b/v1' }), []).protocol).toBe('ws');
    });

    it('says what the person wrote of the connection, and nothing when it is blank', () => {
        expect(serverOfConnection(connection({ description: 'La **real**.' }), [])).toMatchObject({
            description: 'La **real**.',
        });
        expect(serverOfConnection(connection({ description: ' ' }), [])).not.toHaveProperty(
            'description',
        );
    });

    it('tells the address with the values of its environment', () => {
        const variables = [{ name: 'host', value: 'a.test', enabled: true, secret: false }];

        expect(
            serverOfConnection(connection({ url: 'wss://{{host}}/live' }), variables),
        ).toMatchObject({
            url: 'wss://{host}/live',
            protocol: 'wss',
            variables: { host: { default: 'a.test' } },
        });
    });

    /** A document says the protocol and the host apart: `ws` beside a host of `wss://a.test` says it twice. */
    it('writes out the variable an address opens with when it is what says the scheme', () => {
        const base = { name: 'baseUrl', value: 'wss://{{host}}/v1', enabled: true, secret: false };
        const opened = connection({ url: '{{baseUrl}}/live' });
        const left = { url: '{baseUrl}/live', protocol: 'ws' };

        expect(serverOfConnection(opened, [base])).toMatchObject({
            url: 'wss://{host}/v1/live',
            protocol: 'wss',
            variables: { host: { default: '' } },
        });
        expect(serverOfConnection(opened, [])).toMatchObject(left);
        expect(serverOfConnection(opened, [{ ...base, value: 'a.test' }])).toMatchObject(left);
        expect(serverOfConnection(opened, [{ ...base, secret: true }])).toMatchObject({
            ...left,
            variables: { baseUrl: { default: '' } },
        });
    });

    it('takes the scheme an address keeps in a variable of its own', () => {
        const scheme = { name: 'scheme', value: 'wss', enabled: true, secret: false };
        const opened = connection({ url: '{{scheme}}://a.test/live' });

        expect(serverOfConnection(opened, [scheme])).toMatchObject({
            url: 'wss://a.test/live',
            protocol: 'wss',
            variables: {},
        });
        expect(serverOfConnection(opened, [])).toMatchObject({
            url: '{scheme}://a.test/live',
            protocol: 'ws',
            variables: { scheme: { default: '' } },
        });
    });
});
