import { describe, expect, it } from 'vitest';

import {
    channelServersOf,
    serversOfDocument,
} from '../../../src/asyncapi/export/document-servers.js';

describe('writing the servers of the document', () => {
    it('splits the url the runtime reads into host and pathname', () => {
        const servers = serversOfDocument([
            {
                name: 'produccion',
                url: 'wss://pasarela.ejemplo.com:443/v1',
                protocol: 'wss',
                security: [],
                variables: {},
                extras: {},
            },
        ]);

        expect(servers).toEqual({
            produccion: { host: 'pasarela.ejemplo.com:443', pathname: '/v1', protocol: 'wss' },
        });
    });

    it('points at the schemes by name, and rides the extras back', () => {
        const servers = serversOfDocument([
            {
                name: 'principal',
                url: 'ws://almacen.ejemplo.com',
                protocol: 'ws',
                security: ['token'],
                variables: {},
                extras: { bindings: { ws: { bindingVersion: '0.1.0' } } },
            },
        ]);

        expect(servers['principal']).toEqual({
            host: 'almacen.ejemplo.com',
            protocol: 'ws',
            security: [{ $ref: '#/components/securitySchemes/token' }],
            bindings: { ws: { bindingVersion: '0.1.0' } },
        });
    });

    it('keeps a url nobody can read as the host, and the document still names it', () => {
        const servers = serversOfDocument([
            {
                name: 'colas',
                url: 'sin-esquema',
                protocol: 'mqtt',
                security: [],
                variables: {},
                extras: {},
            },
        ]);

        expect(servers['colas']).toEqual({ host: 'sin-esquema', protocol: 'mqtt' });
    });

    it('keeps the braces of a variable where it is written, and says only the ones it names', () => {
        const [server] = Object.values(
            serversOfDocument([
                {
                    name: 'salas',
                    url: 'wss://{Host}:{port}/salas/{sala}?token={token}',
                    protocol: 'wss',
                    description: 'La de **verdad**.',
                    security: [],
                    variables: {
                        Host: { default: 'a.test' },
                        port: { default: '443' },
                        sala: { default: '' },
                        token: { default: '' },
                    },
                    extras: {},
                },
            ]),
        );

        expect(server).toEqual({
            host: '{Host}:{port}',
            pathname: '/salas/{sala}',
            protocol: 'wss',
            description: 'La de **verdad**.',
            variables: {
                Host: { default: 'a.test' },
                port: { default: '443' },
                sala: { default: '' },
            },
        });
    });

    it.each([
        ['WS://ana:clave@a.test:8080/', { host: 'a.test:8080', pathname: '/' }],
        ['ws://a.test', { host: 'a.test' }],
        ['ws://[::1]:8080#top', { host: '[::1]:8080' }],
        ['a.test/live', { host: 'a.test', pathname: '/live' }],
        ['', { host: '' }],
    ])('reads the host and the path of %j', (url, place) => {
        const servers = serversOfDocument([
            { name: 'uno', url, protocol: 'ws', security: [], variables: {}, extras: {} },
        ]);

        expect(servers['uno']).toEqual({ ...place, protocol: 'ws' });
    });

    it.each([
        ['{baseUrl}/live', { host: '{baseUrl}', pathname: '/live' }, '{baseUrl}/live', 'baseUrl'],
        ['{baseUrl}?t={t}', { host: '{baseUrl}' }, '{baseUrl}', 'baseUrl'],
        ['{Scheme}://a.test', { host: 'a.test' }, '{Scheme}://a.test', 'Scheme'],
    ])('says beside its parts the address %j, with its variable', (url, place, beside, name) => {
        const filled = { default: '' };
        const variables = { baseUrl: filled, Scheme: filled, t: filled };
        const servers = serversOfDocument([
            { name: 'uno', url, protocol: 'ws', security: [], variables, extras: {} },
        ]);

        expect(servers['uno']).toEqual({
            ...place,
            protocol: 'ws',
            'x-mandor-url': beside,
            variables: { [name]: filled },
        });
    });
});

describe('the servers one channel points at', () => {
    const written = { 'a/b': { host: 'a.test' }, c: { host: 'c.test' }, d: { host: 'c.test' } };

    it('says none for a channel offered on all of them', () => {
        expect(channelServersOf(undefined, written)).toEqual({});
    });

    it('points at each by its escaped name, once for those that read the same', () => {
        expect(channelServersOf(['a/b', 'c', 'd'], written)).toEqual({
            servers: [{ $ref: '#/servers/a~1b' }, { $ref: '#/servers/d' }],
        });
    });
});
