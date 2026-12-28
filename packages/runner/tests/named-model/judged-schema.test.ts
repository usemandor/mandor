import { describe, expect, it } from 'vitest';

import { judgedSchema } from '../../src/named-model/judged-schema.js';

describe('a schema as it is checked', () => {
    it('comes whole, with the models it calls and nothing to tell', () => {
        const models = new Map([['Order', '{"type": "object"}']]);
        const { text, missing } = judgedSchema('{"$ref": "Order"}', models);

        expect(JSON.parse(text)).toEqual({
            $ref: 'mandor://model/Order/',
            $defs: { Order: { $id: 'mandor://model/Order/', type: 'object' } },
        });
        expect(missing).toBeUndefined();
    });

    it('tells every name no model goes by', () => {
        const calls = '{"allOf": [{"$ref": "Order"}, {"$ref": "Line"}]}';

        expect(judgedSchema(calls).missing).toBe(
            'No model is called "Order", "Line", so what it asks was not checked.',
        );
    });
});
