import { describe, expect, it } from 'vitest';

import { IMPORT_FILE_BYTES } from '@mandor/interop-core';

import { droppedDocuments } from '../../src/preload/dropped-documents.js';

/** Electron answers '' for a file it did not take from the disk. */
function nowhere(): string {
    return '';
}

describe('what was dropped, as main is told', () => {
    it('gives the text of a file made by the page, and no path', async () => {
        const made = new File(['{"a":1}'], 'made.json');

        await expect(droppedDocuments([made], nowhere)).resolves.toEqual([
            { name: 'made.json', text: '{"a":1}' },
        ]);
    });

    it('gives the path alone of a file of the disk, without reading it', async () => {
        const file = Object.assign(new File([], 'a.json'), {
            text: () => Promise.reject(new Error('read')),
        });

        await expect(droppedDocuments([file], () => '/a.json')).resolves.toEqual([
            { path: '/a.json' },
        ]);
    });

    it('sends the size of one too large to cross, rounded up', async () => {
        const huge = new File(['x'], 'huge.har');

        Object.defineProperty(huge, 'size', { value: IMPORT_FILE_BYTES + 1 });

        await expect(droppedDocuments([huge], nowhere)).resolves.toEqual([
            { name: 'huge.har', megabytes: 257 },
        ]);
    });
});
