import { describe, expect, it } from 'vitest';

import {
    plainExtras,
    plainSchema,
    writesJsonSchema,
} from '../../../src/asyncapi/document/schema-format.js';

const DRAFT_07 = 'application/schema+json;version=draft-07';
const AVRO = 'application/vnd.apache.avro;version=1.9.0';

describe('the format a schema says', () => {
    it.each([
        'application/vnd.aai.asyncapi;version=3.0.0',
        'application/vnd.aai.asyncapi+json;version=2.6.0',
        'application/schema+yaml;version=draft-04',
        'application/schema+json',
    ])('reads %s as JSON Schema', (format) => {
        expect(writesJsonSchema(format)).toBe(true);
    });

    it.each([AVRO, 'application/vnd.google.protobuf;version=3', 'application/json', undefined])(
        'does not read %s as one',
        (format) => {
            expect(writesJsonSchema(format)).toBe(false);
        },
    );

    it('takes the schema out of its wrapper only when the format is JSON Schema', () => {
        const wrapped = { schemaFormat: DRAFT_07, schema: { type: 'string' } };
        const avro = { schemaFormat: AVRO, schema: { type: 'string' } };

        expect(plainSchema(wrapped)).toEqual({ type: 'string' });
        expect(plainSchema({ schemaFormat: DRAFT_07, schema: false })).toBe(false);
        expect(plainSchema(avro)).toBe(avro);
        expect(plainSchema({ schemaFormat: DRAFT_07 })).toEqual({ schemaFormat: DRAFT_07 });
        expect(plainSchema('text')).toBe('text');
    });

    it('puts a language said beside the schema around it, whatever the schema is', () => {
        const schema = 'message X { string a = 1; }';

        expect(plainSchema(schema, AVRO)).toEqual({ schemaFormat: AVRO, schema });
    });

    it('writes the limits of draft-04 as numbers, at any depth and nowhere else', () => {
        const schema = {
            properties: {
                low: { minimum: 1, exclusiveMinimum: true },
                high: { maximum: 9, exclusiveMaximum: false },
                none: { exclusiveMaximum: true },
                later: { exclusiveMinimum: 3 },
            },
            default: { exclusiveMinimum: true },
        };

        expect(plainSchema(schema, DRAFT_07)).toEqual({
            properties: {
                low: { exclusiveMinimum: 1 },
                high: { maximum: 9 },
                none: {},
                later: { exclusiveMinimum: 3 },
            },
            default: { exclusiveMinimum: true },
        });
    });

    it('takes the headers of a message out of their wrapper and leaves the rest', () => {
        const headers = { schemaFormat: DRAFT_07, schema: { type: 'object' } };

        expect(plainExtras({ headers, title: 'a' })).toEqual({
            headers: { type: 'object' },
            title: 'a',
        });
        expect(plainExtras({ title: 'a' })).toEqual({ title: 'a' });
    });
});
