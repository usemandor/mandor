import type { Connection } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { isEventStream } from '../../../src/insomnia/document/is-event-stream.js';
import { readV5 } from '../../../src/insomnia/document/read-v5.js';
import { documentsOf } from '../../../src/insomnia/export/documents-of.js';
import { eventStreamDocumentOf } from '../../../src/insomnia/export/event-stream-document.js';
import { dialedUrlOf } from '../../../src/insomnia/import/dialed-url-of.js';
import { eventStreamResourceOf } from '../../../src/insomnia/import/event-stream-connection.js';
import { isWebSocket, isWebSocketOrStream } from '../../../src/insomnia/import/is-connection.js';
import { SYNC_WORKSPACE } from '../support/sample-workspace.js';

/** A Server-Sent Events connection with the things its one request can carry. */
const NEWS: Connection = {
    id: 'news',
    name: 'News',
    transport: 'sse',
    url: 'https://{{host}}/news',
    headers: [
        { key: 'x-room', value: '7', enabled: true },
        { key: 'accept', value: 'application/json', enabled: true },
    ],
    params: [{ key: 'room', value: '1', enabled: true }],
    environmentId: null,
    description: 'The public feed',
    auth: { type: 'bearer', token: '{{token}}' },
};

function writtenStream() {
    const [file] = documentsOf({ ...SYNC_WORKSPACE, connections: [NEWS], collections: [] });
    const [document] = readV5(file?.document);
    const [node] = document?.children ?? [];

    if (node === undefined || !isEventStream(node)) {
        throw new Error('no event stream was written');
    }

    return node;
}

describe('a stream of server-sent events that leaves in Insomnia', () => {
    it('is a GET that asks for the stream, its own Accept row giving way', () => {
        expect(eventStreamDocumentOf(NEWS, undefined)).toMatchObject({
            method: 'GET',
            headers: [
                { name: 'Accept', value: 'text/event-stream' },
                { name: 'x-room', value: '7' },
            ],
        });
        expect(eventStreamDocumentOf(NEWS, undefined)['headers']).toHaveLength(2);
    });

    it('says no more than a bare connection has, under the auth of its workspace', () => {
        const bare: Connection = {
            id: 'bare',
            name: 'Bare',
            transport: 'sse',
            url: 'https://api.test/news',
            headers: [],
            environmentId: null,
        };
        const alone = eventStreamDocumentOf(bare, undefined);

        expect(alone).toEqual({
            url: 'https://api.test/news',
            name: 'Bare',
            meta: { id: expect.any(String) as unknown },
            method: 'GET',
            headers: [{ name: 'Accept', value: 'text/event-stream' }],
        });
        expect(eventStreamDocumentOf(bare, { type: 'bearer', token: 't' })).toMatchObject({
            authentication: { type: 'bearer', token: 't' },
        });
    });

    it('is a connection for an app of connections and a request for one that sends them', () => {
        const node = writtenStream();

        expect(isWebSocketOrStream(node)).toBe(true);
        expect(isWebSocket(node)).toBe(false);
    });

    it('comes back as the same connection when the import reads what the export wrote', () => {
        const resource = eventStreamResourceOf(writtenStream(), 'workspace:wrk', 'news');

        expect(resource.degradations).toEqual([]);
        expect(resource.fields).toMatchObject({
            name: 'News',
            url: 'https://{{host}}/news',
            transport: 'sse',
            headers: [{ key: 'x-room', value: '7', enabled: true }],
            params: [{ key: 'room', value: '1', enabled: true }],
            description: 'The public feed',
            auth: { type: 'bearer', token: '{{token}}' },
        });
    });

    it('dials a path parameter in its place, and plain http when no scheme is written', () => {
        const node = {
            ...writtenStream(),
            url: 'localhost:4010/rooms/:room',
            pathParameters: [{ name: 'room', value: 'a b' }],
        } as ReturnType<typeof writtenStream>;

        expect(dialedUrlOf(node)).toBe('localhost:4010/rooms/a%20b');
        expect(eventStreamResourceOf(node, 'workspace:wrk', 'news').fields['url']).toBe(
            'http://localhost:4010/rooms/a%20b',
        );
    });
});
