import { describe, expect, it } from 'vitest';

import { documentsOf } from '../../src/insomnia/export/documents-of.js';
import { readFiles } from '../../src/insomnia/import/read-files.js';
import { isWebSocket } from '../../src/insomnia/import/is-connection.js';
import { insomniaCodec, insomniaStreamsCodec } from '../../src/insomnia/insomnia-codec.js';

const STREAM = [
    'type: collection.insomnia.rest/5.0',
    'name: Feed',
    'collection:',
    '  - name: Prices',
    '    url: https://api.test/prices',
    '    method: GET',
    '    headers:',
    '      - name: Accept',
    '        value: text/event-stream',
    '',
].join('\n');

describe('insomniaCodec', () => {
    it('reads through the import of its format', async () => {
        const files = [{ name: 'stream.yaml', text: STREAM }];

        expect(await insomniaCodec.read(files, 'collection')).toEqual(
            await readFiles(files, isWebSocket),
        );
    });

    /** What an app of connections dials, an app of requests keeps as the request it was. */
    it('reads an event stream as a connection only for an app of connections', async () => {
        const files = [{ name: 'stream.yaml', text: STREAM }];
        const kept = await insomniaCodec.read(files, 'collection');
        const dialed = await insomniaStreamsCodec.read(files, 'collection');

        expect(dialed).not.toEqual(kept);
    });

    it('writes through the export of its format', () => {
        expect(insomniaCodec.documentsOf).toBe(documentsOf);
    });

    it('prints a document as YAML, which is how Insomnia 5 writes it', () => {
        expect(insomniaCodec.textOf({ type: 'collection.insomnia.rest/5.0', collection: [] })).toBe(
            'type: collection.insomnia.rest/5.0\ncollection: []\n',
        );
    });
});
