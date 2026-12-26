import { describe, expect, it } from 'vitest';

import { isUnreadableSchema, parsedSchema } from '../../src/format/parsed-schema.js';

describe('a schema as the object it is', () => {
    it('reads the text as the object it is', () => {
        expect(parsedSchema('{"type":"object"}')).toEqual({ type: 'object' });
    });

    it('says nothing for no text or an empty one', () => {
        expect(parsedSchema(undefined)).toBeUndefined();
        expect(parsedSchema('')).toBeUndefined();
    });

    it('says nothing for text that is not JSON or not an object', () => {
        expect(parsedSchema('{"type":')).toBeUndefined();
        expect(parsedSchema('[1]')).toBeUndefined();
        expect(parsedSchema('"text"')).toBeUndefined();
    });
});

describe('a schema no document can say', () => {
    it.each(['{"type":', '[1]', '"text"', 'true'])('is one like %s', (schema) => {
        expect(isUnreadableSchema(schema)).toBe(true);
    });

    it.each(['', '{}', '{"type":"object"}'])('is not one like %j', (schema) => {
        expect(isUnreadableSchema(schema)).toBe(false);
    });
});
