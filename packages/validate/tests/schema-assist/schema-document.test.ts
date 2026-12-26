import { describe, expect, it } from 'vitest';

import {
    anchorsOf,
    declaredTypes,
    keysOf,
    memberOf,
    objectAt,
    readSchemaDocument,
    referencesOf,
    stringsOf,
} from '../../src/schema-assist/schema-document.js';

describe('a schema document read as it stands', () => {
    it('falls to 2020-12 unless its $schema names draft-07', () => {
        expect(readSchemaDocument('{}').dialect).toBe('2020-12');
        expect(readSchemaDocument('{"$schema": 7}').dialect).toBe('2020-12');
        expect(
            readSchemaDocument('{"$schema": "http://json-schema.org/draft-07/schema#"}').dialect,
        ).toBe('draft-07');
    });

    it('finds objects, keys, members and strings, and nothing where there is none', () => {
        const document = readSchemaDocument('{"a": {"b": ["x", 1, "y"]}, "c": 1, "d": "z"}');
        const a = objectAt(document, ['a']);

        expect(keysOf(objectAt(document, []))).toEqual(['a', 'c', 'd']);
        expect(stringsOf(memberOf(a, 'b'))).toEqual(['x', 'y']);
        expect(stringsOf(memberOf(objectAt(document, []), 'd'))).toEqual(['z']);
        expect(objectAt(document, ['c'])).toBeUndefined();
        expect(objectAt(readSchemaDocument(''), [])).toBeUndefined();
        expect(keysOf(undefined)).toEqual([]);
        expect(stringsOf(undefined)).toEqual([]);
    });

    it('reads the declared types, an integer as a number and boolean or null as none', () => {
        const document = readSchemaDocument('{"type": ["integer", "null", "object"]}');

        expect(declaredTypes(objectAt(document, []))).toEqual(['number', 'object']);
    });

    it('writes a percent sign as the fragment of a reference has to', () => {
        const document = readSchemaDocument('{"$defs": {"50% off": {}, "a%20b": {}}}');

        expect(referencesOf(document)).toEqual(['#', '#/$defs/50%25 off', '#/$defs/a%2520b']);
    });

    it('says what a reference can reach, and an empty document reaches nothing', () => {
        const document = readSchemaDocument(
            '{"$defs": {"a~b": {"$anchor": "x"}}, "properties": {"p": {"$defs": {"q": {}}}}}',
        );

        expect(referencesOf(document)).toEqual([
            '#',
            '#/$defs/a~0b',
            '#/properties/p/$defs/q',
            '#x',
        ]);
        expect(referencesOf(readSchemaDocument(''))).toEqual([]);
        expect(anchorsOf(readSchemaDocument(''), '$anchor')).toEqual([]);
    });
});
