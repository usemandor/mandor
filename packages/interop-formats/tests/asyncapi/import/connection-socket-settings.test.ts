import { type WorkspaceData, workspaceToIr } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { parseAsyncapiDocument } from '../../../src/asyncapi/document/parse-asyncapi-document.js';
import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

const CHAT = {
    id: 'chat',
    name: 'Chat',
    transport: 'socketio' as const,
    url: 'https://chat.test',
    headers: [{ key: 'X-Client', value: 'desk', enabled: true, description: 'Who calls.' }],
    params: [
        { key: 'tenant', value: '{{tenant}}', enabled: true },
        { key: 'debug', value: '1', enabled: false },
    ],
    environmentId: null,
    socketio: {
        namespace: '/agents',
        enginePath: '/rt',
        engineTransport: 'websocket-only' as const,
        version: 'v4' as const,
        ackTimeoutMs: 2000,
        verifyCertificate: false,
        auth: { token: '{{token}}', client: 'literal-pass' },
        disabledAuth: { old: 'literal-old' },
    },
    websocket: { subprotocols: ['desk.v1'], verifyCertificate: false },
};

const DATA: WorkspaceData = {
    name: 'Desk',
    connections: [CHAT],
    environments: [],
    globals: [],
    docs: [],
    collections: [
        {
            name: 'Chat',
            settings: { variables: [], headers: [] },
            folders: [],
            items: [
                {
                    kind: 'socketio',
                    name: 'say',
                    tags: [],
                    body: { event: 'say', payload: '{}' },
                },
            ],
        },
    ],
};

const document = irToDocument(workspaceToIr(DATA));
const text = JSON.stringify(document);

describe('a Socket.IO connection that leaves', () => {
    it('says its namespace in the path of its server', () => {
        expect(document['servers']).toMatchObject({
            Chat: { host: 'chat.test', pathname: '/agents' },
        });
    });

    it('says its headers and query by the ws binding of its channels', async () => {
        await expect(parseAsyncapiDocument(text)).resolves.toBeTruthy();
        expect(document['channels']).toMatchObject({
            say: {
                bindings: {
                    ws: {
                        headers: {
                            type: 'object',
                            properties: { 'X-Client': { type: 'string', default: 'desk' } },
                        },
                        query: { properties: { tenant: { default: '{{tenant}}' } } },
                    },
                },
            },
        });
    });

    it('says which auth entries it has and none of their literal values', () => {
        expect(text).not.toContain('literal-pass');
        expect(text).not.toContain('literal-old');
        expect(text).not.toContain('verifyCertificate');
    });
});

describe('a Socket.IO connection that comes back', () => {
    it('has its address, rows and settings as they were, its auth entries waiting', async () => {
        const resources = importResourcesOf(await documentToInterop(text));
        const connection = resources.find(({ place }) => place === 'connection');

        expect(connection?.fields).toMatchObject({
            url: 'https://chat.test',
            headers: CHAT.headers,
            params: CHAT.params,
            socketio: {
                namespace: '/agents',
                enginePath: '/rt',
                engineTransport: 'websocket-only',
                version: 'v4',
                ackTimeoutMs: 2000,
                auth: { token: '{{token}}', client: '' },
                disabledAuth: { old: '' },
            },
            websocket: { subprotocols: ['desk.v1'] },
        });
    });

    it('takes the rows of the ws binding from a document nobody else wrote beside', async () => {
        const foreign = {
            asyncapi: '3.0.0',
            info: { title: 'Desk', version: '1.0.0' },
            servers: { live: { host: 'a.test', protocol: 'wss' } },
            channels: {
                say: {
                    address: 'say',
                    bindings: {
                        ws: {
                            headers: {
                                type: 'object',
                                properties: { 'X-Key': { type: 'string', default: 'k' } },
                            },
                            query: { type: 'object', properties: { room: { type: 'string' } } },
                        },
                    },
                },
            },
        };
        const resources = importResourcesOf(await documentToInterop(JSON.stringify(foreign)));
        const connection = resources.find(({ place }) => place === 'connection');

        expect(connection?.fields).toMatchObject({
            headers: [{ key: 'X-Key', value: 'k', enabled: true }],
            params: [{ key: 'room', value: '', enabled: true }],
        });
    });
});
