import { describe, expect, it } from 'vitest';

import { withFileIds } from '../../src/request/with-file-ids.js';

const FILE = { key: 'photo', kind: 'file', value: '' };
const TEXT = { key: 'photo', kind: 'text', value: 'x' };

function form(...fields: unknown[]) {
    return { body: { fields, type: 'form' }, method: 'POST' };
}

describe('the ids of the files of a request written without them', () => {
    it('are one for each file field, by its name and turn, and the same every time', () => {
        const written = form(FILE, TEXT, FILE, 'broken');
        const given = form(
            { ...FILE, local: { id: 'photo#0' } },
            TEXT,
            { ...FILE, local: { id: 'photo#1' } },
            'broken',
        );

        expect(withFileIds(written)).toEqual(given);
        expect(withFileIds(given)).toEqual(given);
    });

    it('are the ones the request had for the same field', () => {
        const held = form(TEXT, { ...FILE, local: { id: 'f1' } }, FILE);

        expect(withFileIds(form(FILE, FILE), held)).toEqual(
            form({ ...FILE, local: { id: 'f1' } }, { ...FILE, local: { id: 'photo#1' } }),
        );
    });

    it('are one for a binary body, the one it had if it had one', () => {
        const binary = { body: { file: '', type: 'binary' } };

        expect(withFileIds(binary)).toEqual({
            body: { file: '', local: { id: 'body' }, type: 'binary' },
        });
        expect(withFileIds(binary, { body: { local: { id: 'f2' } } })).toEqual({
            body: { file: '', local: { id: 'f2' }, type: 'binary' },
        });
        expect(withFileIds({ body: { local: { id: 'f3' }, type: 'binary' } })).toEqual({
            body: { local: { id: 'f3' }, type: 'binary' },
        });
    });

    it('are none where there is no file', () => {
        for (const request of [{ body: 'text' }, { body: { type: 'json' } }, { url: 'x' }]) {
            expect(withFileIds(request)).toBe(request);
        }

        expect(withFileIds({ body: { type: 'form' } })).toEqual({
            body: { fields: [], type: 'form' },
        });
    });
});
