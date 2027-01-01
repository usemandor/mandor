import { describe, expect, it } from 'vitest';

import { insomniaFormat } from '../../src/insomnia/insomnia-format.js';
import { insomniaStreamsFormat } from '../../src/insomnia/insomnia-streams-format.js';

const STREAM = {
    path: 'c.yaml',
    text: [
        'type: collection.insomnia.rest/5.0',
        'schema_version: "5.1"',
        'name: Feed',
        'collection:',
        '  - url: https://localhost:4010/news',
        '    name: News',
        '    method: GET',
        '    headers:',
        '      - name: Accept',
        '        value: text/event-stream',
        '',
    ].join('\n'),
};

describe('insomniaStreamsFormat', () => {
    it('is Insomnia, and only reads it its own way', () => {
        expect({ ...insomniaStreamsFormat, load: insomniaFormat.load }).toEqual(insomniaFormat);
    });

    it('brings a request that asks for an event stream as a connection', async () => {
        const codec = await insomniaStreamsFormat.load();
        const read = await codec.read([STREAM], 'collection');

        expect(read.resources).toContainEqual(
            expect.objectContaining({
                place: 'connection',
                fields: expect.objectContaining({ transport: 'sse' }) as unknown,
            }),
        );
    });

    it('leaves it a request for an app that sends requests', async () => {
        const codec = await insomniaFormat.load();
        const read = await codec.read([STREAM], 'collection');

        expect(read.resources.filter(({ place }) => place === 'connection')).toEqual([]);
    });
});
