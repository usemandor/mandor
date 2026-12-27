import { describe, expect, it } from 'vitest';

import { schemaFields } from '../../src/schema-fields/schema-fields.js';

describe('the fields a schema declares at its first level', () => {
    it('says the name, the type, whether it is owed and what it is', () => {
        const text = `{
            // what a subscription asks for
            "type": "object",
            "required": ["symbols"],
            "properties": {
                "symbols": { "type": "array", "items": { "type": "string" }, "description": "Pairs." },
                "every": { "type": ["integer", "null"] },
            },
        }`;

        expect(schemaFields(text)).toEqual([
            { description: 'Pairs.', name: 'symbols', required: true, type: 'string[]' },
            { description: '', name: 'every', required: false, type: 'integer | null' },
        ]);
    });

    it('names a reference by its last step, and an enum and a choice for what they are', () => {
        const text = `{ "properties": {
            "order": { "$ref": "#/$defs/Order" },
            "side": { "enum": ["buy", "sell"] },
            "note": { "anyOf": [{ "type": "string" }, { "type": "null" }] },
            "rows": { "type": "array", "items": { "$ref": "#/$defs/Row" } },
            "any": {},
            "open": true,
            "list": { "type": "array" }
        } }`;

        expect(schemaFields(text)?.map((field) => field.type)).toEqual([
            'Order',
            'enum',
            'string | null',
            'Row[]',
            '',
            '',
            'array',
        ]);
    });

    it('keeps together the types of a list whose items are of several', () => {
        const text = `{ "properties": {
            "mixed": { "type": "array", "items": { "type": ["number", "string"] } }
        } }`;

        expect(schemaFields(text)?.[0]?.type).toBe('(number | string)[]');
    });

    it('reads a template written bare where a value goes', () => {
        const text = '{ "properties": { "a": { "type": "string", "default": {{who}} } } }';

        expect(schemaFields(text)).toHaveLength(1);
    });

    it('is nothing for what is no object with properties, or does not read', () => {
        expect(schemaFields('')).toBeNull();
        expect(schemaFields('{ "type": "string" }')).toBeNull();
        expect(schemaFields('[1]')).toBeNull();
        expect(schemaFields('{ "properties": [] }')).toBeNull();
        expect(schemaFields('{ "properties": {} }')).toBeNull();
        expect(schemaFields('{ "properties": { "a": {} ')).toBeNull();
    });

    it('says each type of a choice once, and nothing for one that says none', () => {
        const text = `{ "properties": { "id": { "anyOf": [
            {}, { "type": "string" }, { "type": "string" }, { "type": "null" }
        ] } } }`;

        expect(schemaFields(text)?.[0]?.type).toBe('string | null');
    });
});
