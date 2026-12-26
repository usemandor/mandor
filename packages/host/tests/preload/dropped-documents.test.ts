import { MIB_BYTES } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { droppedDocuments } from '../../src/preload/dropped-documents.js';

function weighing(name: string, bytes: number): File {
    return Object.defineProperty(new File(['x'], name), 'size', { value: bytes });
}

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

    it('sends the size, rounded up, of one past the most an import can be set to take', async () => {
        const most = 500 * MIB_BYTES;
        const files = [weighing('most.har', most), weighing('huge.har', most + 1)];

        await expect(droppedDocuments(files, nowhere)).resolves.toEqual([
            { name: 'most.har', text: 'x' },
            { name: 'huge.har', megabytes: 501 },
        ]);
    });
});
