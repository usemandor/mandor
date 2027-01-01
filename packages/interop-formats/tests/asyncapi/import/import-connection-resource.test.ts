import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
    connectionClaimFingerprint,
    degradation,
    type ImportResource,
    type InteropDocument,
    type InteropServer,
} from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { connectionResourceOf } from '../../../src/asyncapi/import/import-connection-resource.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

function textOf(fixture: string): string {
    return readFileSync(fileURLToPath(new URL(`../fixtures/${fixture}`, import.meta.url)), 'utf8');
}

/** The schemes the document of these tests declares by name. */
const SECURITY: InteropDocument['security'] = {
    user: { type: 'userPassword', extras: {} },
    token: { type: 'http', extras: { scheme: 'bearer' } },
    key: { type: 'httpApiKey', extras: { name: 'X-Key', in: 'header' } },
};

function resourceOf(overrides: Partial<InteropServer>): ImportResource {
    const server = {
        name: 'produccion',
        url: 'wss://pasarela.example/v1',
        protocol: 'wss',
        security: [],
        variables: {},
        extras: {},
        ...overrides,
    };

    return connectionResourceOf(server, {
        sourceId: 'abc',
        route: 'produccion',
        security: SECURITY,
    });
}

describe('connectionResourceOf', () => {
    it('builds one connection per server, websocket when the wire speaks websocket', async () => {
        const ir = await documentToInterop(textOf('pasarela-3.yaml'));
        const connections = importResourcesOf(ir).filter(({ place }) => place === 'connection');

        expect(connections).toMatchObject([
            {
                place: 'connection',
                itemKind: null,
                route: 'produccion',
                name: 'produccion',
                fields: {
                    name: 'produccion',
                    url: 'wss://pasarela.ejemplo.com:443/v1',
                    transport: 'websocket',
                    bindings: { ws: { bindingVersion: '0.1.0', query: { token: '{{token}}' } } },
                },
                origin: { kind: 'asyncapi', sourceId: ir.sourceId },
            },
        ]);
    });

    it('claims everything it says of the connection, so an edit of any of it is told', () => {
        const { fields, origin } = resourceOf({ description: 'La de verdad.', security: ['key'] });

        expect(origin).toEqual({
            kind: 'asyncapi',
            sourceId: 'abc',
            fingerprint: connectionClaimFingerprint('produccion', fields),
        });
    });

    it('reads the socket.io declaration from the server bindings, not only from the protocol', () => {
        const extras = { bindings: { ws: { 'x-socketio': true } } };

        expect(resourceOf({ protocol: 'wss', extras }).fields).toMatchObject({
            transport: 'socketio',
            url: 'https://pasarela.example/v1',
        });
    });

    it('says nothing of the headers, which are for the person to add', () => {
        expect(resourceOf({}).fields).not.toHaveProperty('headers');
    });

    it('names a plain websocket server without complaints', () => {
        const resource = resourceOf({});

        expect(resource.fields).toMatchObject({
            transport: 'websocket',
            url: 'wss://pasarela.example/v1',
        });
        expect(resource.fields).not.toHaveProperty('auth');
        expect(resource.degradations).toEqual([]);
    });

    it('says that a protocol nobody dials here enters as a websocket', () => {
        expect(resourceOf({ protocol: 'amqp', url: 'wss://a.test' }).degradations).toEqual([
            degradation('protocolAsWebsocket', { protocol: 'amqp' }),
        ]);
    });

    it('dials a broker with the scheme an address has, not the name of its protocol', () => {
        const resource = resourceOf({ protocol: 'secure-mqtt', url: 'secure-mqtt://b.test' });

        expect(resource.fields).toMatchObject({ transport: 'mqtt', url: 'mqtts://b.test' });
        expect(resource.degradations).toEqual([]);
    });

    it('writes the address with the values the document gives, and says which they were', () => {
        const resource = resourceOf({
            url: 'wss://{host}/salas/{id}/{{old}}',
            description: 'La de verdad.',
            variables: { host: { default: 'a.test' } },
        });

        expect(resource.fields).toMatchObject({
            url: 'wss://a.test/salas/{id}/{{old}}',
            description: 'La de verdad.',
        });
        expect(resource.degradations).toEqual([
            degradation('serverVariablesFilled', {
                server: 'produccion',
                values: 'host = a.test',
            }),
        ]);
    });

    it('leaves a variable the document gives no value for to fill in, as a person writes one', () => {
        const resource = resourceOf({
            url: 'wss://a.test/{sala}',
            variables: { sala: { default: '' } },
        });

        expect(resource.fields).toMatchObject({ url: 'wss://a.test/{{sala}}' });
        expect(resource.degradations).toEqual([
            degradation('serverVariablesFilled', {
                server: 'produccion',
                values: 'sala = {{sala}}',
            }),
        ]);
    });

    /** The parser says the address of a server with its protocol, and nobody dials `socket.io://`. */
    it.each([
        ['socket.io', 'socket.io://a.test/', 'https://a.test/'],
        ['socketio', 'socketio://a.test/', 'https://a.test/'],
        ['socket.io', 'ws://a.test/', 'http://a.test/'],
        ['socket.io', 'http://a.test/', 'http://a.test/'],
    ])('gives a %s server an address Socket.IO dials: %s', (protocol, url, dialed) => {
        expect(resourceOf({ protocol, url }).fields).toMatchObject({
            transport: 'socketio',
            url: dialed,
        });
    });
});

describe('the auth of the connection a server becomes', () => {
    it('is the first of the schemes the server takes that Mandor holds', () => {
        const resource = resourceOf({ security: ['user', 'key', 'token'] });

        expect(resource.fields).toMatchObject({
            auth: { type: 'apikey', name: 'X-Key', value: '{{apiKey}}', in: 'header' },
        });
        expect(resource.degradations).toEqual([]);
    });

    it('is none when Mandor holds none of them, and each says why', () => {
        const resource = resourceOf({ security: ['user', 'otro'] });

        expect(resource.fields).not.toHaveProperty('auth');
        expect(resource.degradations).toEqual([
            degradation('securityTypeUnsupported', { type: 'userPassword', name: 'user' }),
            degradation('securityNotDeclared', { name: 'otro' }),
        ]);
    });

    it('is read from a document of 2.x and of 3.x, by name or written in place', async () => {
        const bearer = { type: 'http', scheme: 'bearer' };
        const info = { title: 't', version: '1' };
        const documents = [
            {
                asyncapi: '2.6.0',
                info,
                servers: { uno: { url: 'wss://a.test', protocol: 'wss', security: [{ t: [] }] } },
                channels: {},
                components: { securitySchemes: { t: bearer } },
            },
            {
                asyncapi: '3.0.0',
                info,
                servers: {
                    uno: {
                        host: 'a.test',
                        protocol: 'wss',
                        security: [{ $ref: '#/components/securitySchemes/t' }],
                    },
                },
                components: { securitySchemes: { t: bearer } },
            },
            {
                asyncapi: '3.0.0',
                info,
                servers: { uno: { host: 'a.test', protocol: 'wss', security: [bearer] } },
            },
        ];

        for (const document of documents) {
            const [connection] = importResourcesOf(
                await documentToInterop(JSON.stringify(document)),
            );

            expect(connection?.fields).toMatchObject({
                url: 'wss://a.test',
                auth: { type: 'bearer', token: '{{token}}' },
            });
        }
    });
});
