import { describe, expect, it } from 'vitest';

import { declaredVariablesOf } from '../../src/editor/declared-variables.js';

const QUERY = 'query Paid($from: Date!, $take: Int = 20, $tags: [String!]) { orders { id } }';

describe('the variables the operation that runs declares', () => {
    it('says each one with its type, the value written for it and its default', () => {
        const written = '{ "from": "2026-01-01", "tags": ["a", "b"] }';

        expect(declaredVariablesOf(QUERY, undefined, written)).toEqual([
            { fallback: undefined, name: 'from', type: 'Date!', value: '"2026-01-01"' },
            { fallback: '20', name: 'take', type: 'Int', value: undefined },
            { fallback: undefined, name: 'tags', type: '[String!]', value: '["a", "b"]' },
        ]);
    });

    it('keeps a template as it was written', () => {
        const [from] = declaredVariablesOf(QUERY, undefined, '{ "from": "{{since}}" }');

        expect(from?.value).toBe('"{{since}}"');
    });

    it('reads a template written bare, and everything after it', () => {
        const read = declaredVariablesOf(QUERY, undefined, '{ "from": {{since}}, "take": 4 }');

        expect(read.map((variable) => variable.value)).toEqual(['{{since}}', '4', undefined]);
    });

    it('reads no value from a text that holds none', () => {
        for (const written of ['', '[1]', 'nonsense', '{ "other": 1 }']) {
            expect(declaredVariablesOf(QUERY, undefined, written)[0]?.value).toBeUndefined();
        }
    });

    it('takes the operation chosen among several', () => {
        const query = 'query A($a: Int) { x } query B($b: ID) { y }';

        expect(declaredVariablesOf(query, 'B', '').map((each) => each.name)).toEqual(['b']);
    });

    it('is empty for a document with no operation to read', () => {
        expect(declaredVariablesOf('query {', undefined, '')).toEqual([]);
        expect(declaredVariablesOf('', undefined, '')).toEqual([]);
        expect(declaredVariablesOf('{ orders { id } }', undefined, '')).toEqual([]);
    });
});
