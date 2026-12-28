// `schema-draft.ts`: what a schema says it is written for, and what that changes of how an
// address and a reference are read.
import { describe, expect, it } from 'vitest';

import {
    addressOf,
    draftOf,
    idKeyOf,
    readsRefAlone,
} from '../../src/schema-resources/schema-draft.js';

describe('the draft of a schema', () => {
    it.each([
        ['http://json-schema.org/draft-07/schema#', 'draft-07'],
        ['https://json-schema.org/draft-07/schema', 'draft-07'],
        ['https://json-schema.org/draft/2020-12/schema', '2020-12'],
        ['https://example.com/own#', 'https://example.com/own'],
    ])('reads %s as %s', (written, draft) => {
        expect(draftOf({ $schema: written })).toBe(draft);
    });

    it('is none where none is written', () => {
        expect([draftOf({}), draftOf(true), draftOf({ $schema: 1 })]).toEqual([
            undefined,
            undefined,
            undefined,
        ]);
    });

    it('writes the address under `id` in draft-04 only', () => {
        expect([idKeyOf('draft-04'), idKeyOf('draft-07'), idKeyOf()]).toEqual(['id', '$id', '$id']);
    });

    it('reads a reference alone before 2019-09', () => {
        expect([
            readsRefAlone('draft-07'),
            readsRefAlone('2019-09'),
            readsRefAlone(undefined),
        ]).toEqual([true, false, false]);
    });
});

describe('an address a schema declares', () => {
    it('is read against the one above it', () => {
        expect(addressOf('b.json', 'https://x.com/a/root')).toBe('https://x.com/a/b.json');
        expect(addressOf('https://y.com/s#', '')).toBe('https://y.com/s');
        expect(addressOf('b.json', '')).toBe('b.json');
    });

    it('is none for a fragment alone, or what is no text', () => {
        expect([addressOf('#foo', ''), addressOf(7, '')]).toEqual([undefined, undefined]);
    });
});
