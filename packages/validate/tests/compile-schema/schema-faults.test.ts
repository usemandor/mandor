import { beforeAll, describe, expect, it } from 'vitest';

import { loadSchemaChecker, schemaFaults } from '../../src/index.js';

/** Each fault as why it is one and the text it stands over. */
function faultsOf(text: string) {
    return schemaFaults(text).map(({ from, to, why, written }) => [
        why,
        text.slice(from, to),
        written,
    ]);
}

beforeAll(async () => {
    await loadSchemaChecker();
});

describe('what keeps a schema from being read (schemaFaults)', () => {
    it('finds nothing in a schema that reads, in one half written and in what is no schema', () => {
        expect(faultsOf('{"$defs": {"a": {}}, "$ref": "#/$defs/a"}')).toEqual([]);
        expect(faultsOf('{"$ref": "#/$defs/a"')).toEqual([]);
        expect(faultsOf('3')).toEqual([]);
        expect(faultsOf('')).toEqual([]);
    });

    it('says nothing of a key written twice, whose text cannot be told', () => {
        const text = '{"properties": {}, "properties": {"a": {"pattern": "("}}}';

        expect(faultsOf(text)).toEqual([]);
    });

    it('stands over a reference to a place the schema does not have', () => {
        const text =
            '{"$defs": {"a": {}}, "allOf": [{"$ref": "#/$defs/a"}, {"$ref": "#/$defs/b"}]}';

        expect(faultsOf(text)).toEqual([['reference', '"#/$defs/b"', '#/$defs/b']]);
    });

    it('stands over a pattern that is no regular expression, and over a name that is not', () => {
        const text =
            '{"properties": {"a": {"pattern": "("}, "b": {"pattern": "\\\\p{L}"}}, "patternProperties": {"[": {}, "^x": {}}}';

        expect(faultsOf(text)).toEqual(
            [
                ['pattern', '"("', '('],
                ['pattern', '"["', '['],
            ].reverse(),
        );
    });

    it('stands over the reference that never moves into the value', () => {
        const text = '{"properties": {"a": {"$ref": "#/properties/a"}, "b": {"$ref": "#"}}}';

        expect(faultsOf(text)).toEqual([['endless', '"#/properties/a"', '#/properties/a']]);
    });
});
