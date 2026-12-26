import { answerDocument } from '@mandor/host/document-worker';
import { PICK_LIMITS } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { SYNC_FORMATS } from '../../../src/main/formats.js';

/** The smallest document of the format the app reads first: 3.1 refuses one with no operation. */
const DOCUMENT = {
    openapi: '3.1.0',
    info: { title: 'Pagos', version: '1' },
    paths: { '/pagos': { get: { responses: { '200': { description: 'ok' } } } } },
};

describe('the worker every import of Mandor Request reads in', () => {
    it('reads a document with the formats the app lists', async () => {
        const reply = await answerDocument(SYNC_FORMATS, {
            source: { name: 'pagos.json', text: JSON.stringify(DOCUMENT) },
            scope: 'workspace',
            limits: PICK_LIMITS,
        });

        expect(reply).toMatchObject({
            kind: 'read',
            format: 'openapi',
            read: { name: 'Pagos' },
        });
    });

    /** The worker finds the format by its id: two with one id would read with the wrong one. */
    it('names each format it lists by an id of its own', () => {
        const ids = SYNC_FORMATS.map((format) => format.id);

        expect(new Set(ids).size).toBe(ids.length);
    });

    it('does nothing when main loads it, since it has no parent to answer', async () => {
        await expect(import('../../../src/main/import-worker.js')).resolves.toBeDefined();
    });
});
