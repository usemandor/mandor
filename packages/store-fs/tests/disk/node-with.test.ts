import { describe, expect, it } from 'vitest';
import { parseDocument } from 'yaml';

import { nodeWith } from '../../src/disk/node-with.js';

describe('the node that says what is wanted', () => {
    const document = parseDocument('list: # las filas\n  - "a"\n');
    const old = document.get('list', true);

    it('is the old one when both say the same', () => {
        expect(nodeWith(document, old, document.createNode(['a']))).toBe(old);
    });

    it('is the one wanted when it is another kind of thing', () => {
        const wanted = document.createNode({ a: 1 });

        expect(nodeWith(document, old, wanted)).toBe(wanted);
    });

    it('is the one wanted when there was nothing', () => {
        const wanted = document.createNode('b');

        expect(nodeWith(document, undefined, wanted)).toBe(wanted);
    });

    it('takes a key set by hand for the same key it would have read', () => {
        const edited = parseDocument('row:\n  a: 1 # uno\n');
        const row = edited.get('row', true);

        edited.setIn(['row', 'b'], 2);

        expect(nodeWith(edited, row, edited.createNode({ a: 1, b: 3 }))).toBe(row);
        expect(String(edited)).toBe('row:\n  a: 1 # uno\n  b: 3\n');
    });

    it('matches a row added by hand, and the others move with their notes', () => {
        const edited = parseDocument('list:\n  - "a" # primera\n');
        const list = edited.get('list', true);

        edited.addIn(['list'], 'b');

        expect(nodeWith(edited, list, edited.createNode(['b', 'a']))).toBe(list);
        expect(String(edited)).toBe('list:\n  - b\n  - "a" # primera\n');
    });

    it('keeps a header written as a pair while the row asked for says the same', () => {
        const written = 'headers:\n  - [ X-Total, "3" ]\n  - [ ETag, v1 ]\n';
        const edited = parseDocument(written);
        const headers = edited.get('headers', true);
        const wanted = [{ name: 'ETag', value: 'v1' }];

        expect(nodeWith(edited, headers, edited.createNode(wanted))).toBe(headers);
        expect(String(edited)).toBe('headers:\n  - [ ETag, v1 ]\n');
    });
});
