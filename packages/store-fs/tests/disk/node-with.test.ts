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
});
