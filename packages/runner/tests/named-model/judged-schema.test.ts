import { describe, expect, it } from 'vitest';

import { judgedSchema } from '../../src/named-model/judged-schema.js';

describe('a schema as it is checked', () => {
    it('comes whole, with the models it calls and nothing to tell', () => {
        const models = new Map([['Order', '{"type": "object"}']]);
        const { text, skipped } = judgedSchema('{"$ref": "Order"}', models);

        expect(JSON.parse(text)).toEqual({
            $ref: 'mandor://model/Order/',
            $defs: { Order: { $id: 'mandor://model/Order/', type: 'object' } },
        });
        expect(skipped).toBeUndefined();
    });

    it('tells every name no model goes by', () => {
        const calls = '{"allOf": [{"$ref": "Order"}, {"$ref": "Line"}]}';

        expect(judgedSchema(calls).skipped).toBe(
            'No model is called "Order", "Line", so what it asks was not checked.',
        );
    });

    it('says of each model it could not judge by why, and not that it is missing', () => {
        const calls = '{"allOf": [{"$ref": "Empty"}, {"$ref": "Old"}, {"$ref": "Gone"}]}';
        const models = new Map([
            ['Empty', ''],
            ['Old', '{"$schema": "http://json-schema.org/draft-07/schema#"}'],
        ]);
        const schema = `{"$schema": "https://json-schema.org/draft/2020-12/schema", "$ref": "#/$defs/c",
            "$defs": {"c": ${calls}}}`;

        expect(judgedSchema(schema, models).skipped).toBe(
            'No model is called "Gone", so what it asks was not checked. ' +
                'The model "Empty" was not checked: it cannot be read as a schema. ' +
                'The model "Old" was not checked: it is written for draft-07 and the schema for 2020-12.',
        );
    });
});
