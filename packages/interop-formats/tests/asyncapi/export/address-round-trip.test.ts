import { type WorkspaceData, workspaceToIr } from '@mandor/interop-core';
import type { ConnectionTransport } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

/** The address a connection comes back with after leaving in a document. */
async function returned(transport: ConnectionTransport, url: string): Promise<unknown> {
    const data: WorkspaceData = {
        name: 'Pasarela',
        connections: [{ id: 'uno', name: 'uno', transport, url, headers: [], environmentId: null }],
        environments: [],
        globals: [],
        docs: [],
        collections: [],
    };
    const document = JSON.stringify(irToDocument(workspaceToIr(data)));
    const resources = importResourcesOf(await documentToInterop(document));

    return resources.find(({ place }) => place === 'connection')?.fields['url'];
}

describe('the address of a connection that leaves and comes back', () => {
    it.each([
        ['websocket', 'wss://a.test/salas/{{sala}}'],
        ['websocket', '{{baseUrl}}/ws'],
        ['websocket', '{{scheme}}://a.test/ws'],
        ['websocket', 'ws://{{host}}/ws'],
        ['socketio', 'https://a.test/chat'],
        ['socketio', 'http://localhost:3000/chat'],
        ['socketio', '{{baseUrl}}/chat'],
    ] as const)('is the one a %s dialed: %s', async (transport, url) => {
        expect(await returned(transport, url)).toBe(url);
    });

    /** Typed without a scheme, Socket.IO dials plain http: the document has to say so. */
    it('has the scheme a Socket.IO typed without one takes', async () => {
        expect(await returned('socketio', 'localhost:3000')).toBe('http://localhost:3000');
    });
});
