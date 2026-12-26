import { describe, expect, it } from 'vitest';

import { schemaOfMeta } from '../../src/workspace/row-schema.js';

describe('the schema a row promises through its type details', () => {
    it('writes the type, the default, the values and the bounds in the type of the row', () => {
        const meta = {
            type: 'integer' as const,
            default: '10',
            enumValues: '10, 20 , 50,',
            min: '>=1',
            max: '100',
            deprecated: true,
        };

        expect(JSON.parse(schemaOfMeta(meta) ?? '')).toEqual({
            type: 'integer',
            default: 10,
            enum: [10, 20, 50],
            minimum: 1,
            maximum: 100,
            deprecated: true,
        });
    });

    it('bounds a text by its length and reads a boolean default', () => {
        expect(JSON.parse(schemaOfMeta({ type: 'string', min: '2', max: '<=8' }) ?? '')).toEqual({
            type: 'string',
            minLength: 2,
            maxLength: 8,
        });
        expect(JSON.parse(schemaOfMeta({ type: 'boolean', default: 'false' }) ?? '')).toEqual({
            type: 'boolean',
            default: false,
        });
    });

    it('keeps a value that does not read as its type as it was typed, and says no unread bound', () => {
        expect(
            JSON.parse(schemaOfMeta({ type: 'number', default: 'many', min: 'x' }) ?? ''),
        ).toEqual({
            type: 'number',
            default: 'many',
        });
    });

    it('says nothing for a row with nothing to promise', () => {
        expect(schemaOfMeta(undefined)).toBeUndefined();
        expect(schemaOfMeta({ required: true, enumValues: ' ', default: '' })).toBeUndefined();
    });
});

describe('a strict bound', () => {
    it('excludes the number it names', () => {
        expect(JSON.parse(schemaOfMeta({ type: 'number', min: '>5', max: '< 10' }) ?? '')).toEqual({
            type: 'number',
            exclusiveMinimum: 5,
            exclusiveMaximum: 10,
        });
    });

    it('counts a text one character further in, as lengths have no exclusive form', () => {
        expect(JSON.parse(schemaOfMeta({ type: 'string', min: '>2', max: '<8' }) ?? '')).toEqual({
            type: 'string',
            minLength: 3,
            maxLength: 7,
        });
    });

    it('says no length that no text can have', () => {
        expect(JSON.parse(schemaOfMeta({ type: 'string', min: '1.5', max: '<0' }) ?? '')).toEqual({
            type: 'string',
        });
    });
});
