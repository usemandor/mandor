import { type WorkspaceData, workspaceToIr } from '@mandor/interop-core';
import type { CollectionItem, ConnectionTransport } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

const SETTINGS = { variables: [], headers: [] };

function connection(name: string, transport: ConnectionTransport) {
    return { id: name, name, transport, url: 'wss://a.test', headers: [], environmentId: null };
}

function item(kind: string, name: string, address: Record<string, unknown>): CollectionItem {
    return {
        kind,
        name,
        tags: [],
        body: { ...address, direction: 'outgoing', payload: '{}', payloadType: 'json' },
    };
}

/**
 * The items a workspace comes back with after leaving in a document. The document says the name of
 * each item beside, so it comes back under it, with its address or event apart.
 */
async function returned(
    transports: ConnectionTransport[],
    items: CollectionItem[],
): Promise<unknown[]> {
    const data: WorkspaceData = {
        name: 'Pasarela',
        connections: transports.map((transport) => connection(transport, transport)),
        environments: [],
        globals: [],
        docs: [],
        collections: [{ name: 'Tráfico', settings: SETTINGS, items, folders: [] }],
    };
    const document = JSON.stringify(irToDocument(workspaceToIr(data)));
    const resources = importResourcesOf(await documentToInterop(document));

    return resources
        .filter(({ place }) => place === 'item')
        .map(({ itemKind, name, fields }) => [itemKind, name, fields['event'], fields['channel']]);
}

const MESSAGE = item('message', 'cobrar', { channel: 'pagos' });
const NAMED = item('socketio', 'saludar', {});
const ELSEWHERE = item('socketio', 'Avisar', { event: 'aviso' });

describe('the kinds of message of a workspace that leaves and comes back', () => {
    it('keeps each kind when the workspace connects with and without Socket.IO', async () => {
        expect(await returned(['websocket', 'socketio'], [MESSAGE, NAMED, ELSEWHERE])).toEqual([
            ['message', 'cobrar', undefined, 'pagos'],
            ['socketio', 'saludar', undefined, undefined],
            ['socketio', 'Avisar', 'aviso', undefined],
        ]);
    });

    it('brings the Socket.IO messages back from a document served only with Socket.IO', async () => {
        expect(await returned(['socketio'], [NAMED, ELSEWHERE])).toEqual([
            ['socketio', 'saludar', undefined, undefined],
            ['socketio', 'Avisar', 'aviso', undefined],
        ]);
    });

    it('brings the messages back from a document served only with WebSocket', async () => {
        expect(await returned(['websocket'], [MESSAGE])).toEqual([
            ['message', 'cobrar', undefined, 'pagos'],
        ]);
    });
});

describe('a binary message that leaves and comes back', () => {
    it('keeps how its bytes are written', async () => {
        const bytes: CollectionItem = {
            kind: 'message',
            name: 'bytes',
            tags: [],
            body: {
                channel: 'pagos',
                direction: 'outgoing',
                payload: '00 ff',
                payloadType: 'binary',
                binaryEncoding: 'hex',
            },
        };
        const data: WorkspaceData = {
            name: 'Pasarela',
            connections: [connection('websocket', 'websocket')],
            environments: [],
            globals: [],
            docs: [],
            collections: [{ name: 'Tráfico', settings: SETTINGS, items: [bytes], folders: [] }],
        };
        const document = JSON.stringify(irToDocument(workspaceToIr(data)));
        const resources = importResourcesOf(await documentToInterop(document));
        const [back] = resources.filter(({ place }) => place === 'item');

        expect(document).toContain('"x-mandor-binary-encoding":"hex"');
        expect(back?.fields).toMatchObject({
            payload: '00 ff',
            payloadType: 'binary',
            binaryEncoding: 'hex',
        });
    });
});
