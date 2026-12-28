import { describe, expect, it } from 'vitest';

import { filesNamedIn, withoutFiles } from '../../src/workspace/without-files.js';

const OLD_FIELD = { enabled: true, key: 'photo', kind: 'file', value: 'data/tea.png' };
const TEXT = { enabled: true, key: 'note', kind: 'text', value: 'green' };
const FIELD = { ...OLD_FIELD, contentType: 'image/png', local: { id: 'f1' }, value: '' };

describe('a request as it leaves or arrives in a document', () => {
    it('keeps the shape of a file field and drops the path an older version wrote', () => {
        const body = { fields: [OLD_FIELD, FIELD, TEXT], type: 'form' };

        expect(withoutFiles({ body, method: 'POST' })).toEqual({
            body: {
                fields: [{ ...OLD_FIELD, value: '' }, FIELD, TEXT],
                type: 'form',
            },
            method: 'POST',
        });
    });

    it('keeps the kind of a binary body, in the request and in its examples', () => {
        const binary = { file: 'data/a.bin', type: 'binary' };
        const examples = [{ name: 'a', request: { body: binary } }, { name: 'b' }, 'broken'];

        expect(withoutFiles({ body: binary, examples })).toStrictEqual({
            body: { type: 'binary' },
            examples: [
                { name: 'a', request: { body: { type: 'binary' } } },
                { name: 'b' },
                'broken',
            ],
        });
    });

    it('leaves what names no file as it was', () => {
        const request = { body: { content: 'a', type: 'text' }, examples: [{ request: {} }] };

        expect(withoutFiles(request)).toEqual(request);
        expect(withoutFiles({ body: { type: 'form' } })).toEqual({ body: { type: 'form' } });
        expect(withoutFiles({ body: 'broken', url: 'x' })).toEqual({ body: 'broken', url: 'x' });
        expect(withoutFiles({ url: 'x' })).toEqual({ url: 'x' });
    });
});

describe('the files a request names', () => {
    it('are the paths of its file fields and binary bodies, examples included', () => {
        const examples = [{ request: { body: { file: 'b.bin', type: 'binary' } } }, {}];
        const body = { fields: [OLD_FIELD, FIELD, TEXT, 'broken'], type: 'form' };

        expect(filesNamedIn({ body, examples })).toEqual(['data/tea.png', 'b.bin']);
        expect(filesNamedIn({ body: 'broken' })).toEqual([]);
        expect(filesNamedIn({})).toEqual([]);
    });
});
