import { describe, expect, it } from 'vitest';
import { parse, parseDocument } from 'yaml';

import { documentTextWith } from '../../src/disk/document-text.js';

const source = `base: &uno
  - key: A
    value: "1"
copia: *uno # la misma
otra: &dos plano
eco: *dos
`;

const rows = [{ key: 'A', value: '1' }];

function written(changes: Record<string, unknown>): string {
    return documentTextWith(parseDocument(source), changes);
}

describe('a document with anchors and aliases', () => {
    it('keeps an alias that still says the same', () => {
        expect(written({ base: rows, copia: rows, otra: 'plano' })).toBe(source);
    });

    it('writes out an alias whose anchor changed, so it keeps what it said', () => {
        const text = written({ base: [{ key: 'A', value: '2' }], otra: 'nuevo' });

        expect(parse(text)).toEqual({
            base: [{ key: 'A', value: '2' }],
            copia: rows,
            otra: 'nuevo',
            eco: 'plano',
        });
        expect(text).toContain('# la misma');
    });

    it.each([
        ['the anchor is taken out', { base: undefined, otra: undefined }],
        ['the anchor is emptied', { base: [] }],
        ['the alias changes', { copia: [{ key: 'B', value: '3' }], eco: 'otro' }],
    ])('can always be written when %s', (_name, changes) => {
        const before = parse(source) as Record<string, unknown>;
        const expected = JSON.parse(JSON.stringify({ ...before, ...changes })) as unknown;

        expect(parse(written(changes))).toEqual(expected);
    });
});
