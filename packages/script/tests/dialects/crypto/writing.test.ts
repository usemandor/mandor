import { describe, expect, it } from 'vitest';

import { textOf, type Draft } from '../../../src/dialects/crypto/draft.js';
import {
    around,
    isClear,
    rangeOf,
    wrap,
    writeSecrets,
    type Writing,
} from '../../../src/dialects/crypto/writing.js';
import { nodeIn } from './support.js';

function writingOf(source: string, text: string): { writing: Writing; draft: Draft } {
    const { script } = nodeIn(source, text);
    const found = {
        dialect: 'cryptojs' as const,
        edits: [],
        from: 0,
        group: -1,
        source: false,
        to: 0,
        translatable: true,
    };
    const draft = { founds: [found], source };

    return { draft, writing: { draft, found, script } };
}

describe('writing a use', () => {
    const source = 'sign(data, key); /* kept */';

    it('writes around what stays, and each secret as its placeholder', () => {
        const { draft, writing } = writingOf(source, 'data');
        const outer = nodeIn(source, 'sign(data, key)').node;
        const inner = nodeIn(source, 'data').node;

        writeSecrets(writing, [{ name: 'k', node: inner }]);
        wrap(writing, around(outer, inner), ['seal(', ')']);

        expect(textOf(draft, { from: 0, to: source.length })).toBe("seal('{{k}}'); /* kept */");
    });

    it('is clear of comments only where none would be written over', () => {
        const { writing } = writingOf(source, 'data');

        expect(isClear(writing, rangeOf(nodeIn(source, 'data').node))).toBe(true);
        expect(isClear(writing, { from: 15, to: source.length })).toBe(false);
    });
});
