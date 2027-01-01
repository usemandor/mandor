import { describe, expect, it } from 'vitest';

import {
    eventStreamConnectionOf,
    type ForeignEventStream,
} from '../../src/import/event-stream-connection.js';
import { degradation } from '../../src/resource/degradation.js';

const where = { kind: 'insomnia', sourceId: 'wrk_1', route: 'news' } as const;

function stream(parts: Partial<ForeignEventStream> = {}): ForeignEventStream {
    return {
        name: 'News',
        url: 'https://localhost:4010/news',
        description: '',
        headers: [],
        query: [],
        auth: undefined,
        degradations: [],
        ...parts,
    };
}

describe('eventStreamConnectionOf', () => {
    it('makes a connection of server-sent events of the name and the url', () => {
        const resource = eventStreamConnectionOf(stream(), where);

        expect(resource).toMatchObject({
            place: 'connection',
            itemKind: null,
            route: 'news',
            fields: { name: 'News', url: 'https://localhost:4010/news', transport: 'sse' },
            origin: { kind: 'insomnia', sourceId: 'wrk_1' },
            degradations: [],
        });
    });

    it('keeps the named headers, the query, the notes and the auth', () => {
        const auth = { type: 'bearer', token: '{{token}}' } as const;
        const resource = eventStreamConnectionOf(
            stream({
                headers: [
                    { key: 'x-room', value: '7', enabled: true },
                    { key: '', value: 'half', enabled: true },
                ],
                query: [{ key: 'room', value: '1', enabled: true }],
                description: 'The public feed',
                auth,
            }),
            where,
        );

        expect(resource.fields).toMatchObject({
            headers: [{ key: 'x-room', value: '7', enabled: true }],
            params: [{ key: 'room', value: '1', enabled: true }],
            description: 'The public feed',
            auth,
        });
    });

    it('says it when the url is not one a stream of events can be dialled at', () => {
        const url = 'ws://localhost:4010/news';
        const resource = eventStreamConnectionOf(stream({ url }), where);

        expect(resource.degradations).toEqual([degradation('urlNotEventStream', { url })]);
    });
});
