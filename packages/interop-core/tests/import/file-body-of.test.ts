import { degradation } from '../../src/resource/degradation.js';
import { describe, expect, it } from 'vitest';

import { binaryBodyOf, fileRowOf, filesLeftBehind } from '../../src/import/file-body-of.js';

const KEPT = degradation('pkceAlways');

describe('fileRowOf', () => {
    it('makes the field of a file with no file, and says to choose the one it named', () => {
        const row = fileRowOf({ key: 'photo', source: 'a/photo.png', enabled: false }, [KEPT]);

        expect(row.field).toEqual({ key: 'photo', value: '', enabled: false, kind: 'file' });
        expect(row.degradations).toEqual([
            KEPT,
            degradation('fileFieldToCopy', { name: 'photo.png', key: 'photo' }),
        ]);
    });

    it('keeps the field the document named no file for, and says nothing', () => {
        const row = fileRowOf(
            { key: 'photo', source: '', enabled: true, contentType: 'image/png' },
            [],
        );

        expect(row.field).toEqual({
            key: 'photo',
            value: '',
            enabled: true,
            kind: 'file',
            contentType: 'image/png',
        });
        expect(row.degradations).toEqual([]);
    });
});

describe('binaryBodyOf', () => {
    it('is a binary body with no file, with the advice to choose the one it named', () => {
        const mapping = binaryBodyOf('C:\\data\\photo.png');

        expect(mapping.body).toEqual({ type: 'binary', file: '' });
        expect(mapping.degradations).toEqual([degradation('fileToCopy', { name: 'photo.png' })]);
    });

    it('is a binary body still when the document named no file', () => {
        expect(binaryBodyOf('')).toEqual({ body: { type: 'binary', file: '' }, degradations: [] });
    });
});

describe('filesLeftBehind', () => {
    const request = {
        body: {
            type: 'form',
            fields: [
                { key: 'photo', value: 'a/photo.png', kind: 'file' },
                { key: 'empty', value: '', kind: 'file' },
                { key: 'note', value: 'a/b.txt', kind: 'text' },
            ],
        },
        examples: [
            {
                request: {
                    body: {
                        type: 'form',
                        fields: [{ key: 'photo', value: 'photo.png', kind: 'file' }],
                    },
                },
            },
            { request: { body: { type: 'binary', file: 'files/data.bin' } } },
        ],
    };

    it('says once each file a request of an older version named, and in which field', () => {
        expect(filesLeftBehind(request)).toEqual([
            degradation('fileFieldToCopy', { name: 'photo.png', key: 'photo' }),
            degradation('fileToCopy', { name: 'data.bin' }),
        ]);
    });

    it('says nothing of a request that names no file', () => {
        expect(filesLeftBehind({ body: { type: 'binary', file: '' } })).toEqual([]);
    });
});
