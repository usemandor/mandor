import { describe, expect, it } from 'vitest';

import { contractOf } from '../contract-of.js';

const CONTRACT = contractOf(`
// A thing on sale.
message Item {
  // The stock keeping unit.
  string unit_code = 1;
  repeated Item parts = 2;
  map<string, int64> stock = 3;
  oneof price { int32 cents = 4; string quote = 5; }
  optional bool sold = 6;
  Colour colour = 7;
}
enum Colour { RED = 0; BLUE = 1; }
`);

describe('describing a message', () => {
    it('gives every field with its JSON name, type, shape and comment', () => {
        const summary = CONTRACT.describeMessage('t.Item');
        const byName = new Map(summary.fields.map((field) => [field.name, field]));

        expect(summary).toMatchObject({ name: 't.Item', comment: 'A thing on sale.' });
        expect(byName.get('unitCode')).toEqual({
            name: 'unitCode',
            protoName: 'unit_code',
            type: 'string',
            repeated: false,
            mapKey: null,
            oneof: null,
            required: false,
            presence: false,
            values: null,
            comment: 'The stock keeping unit.',
        });
        expect(byName.get('parts')).toMatchObject({ type: 't.Item', repeated: true });
        expect(byName.get('stock')).toMatchObject({ type: 'int64', mapKey: 'string' });
        expect(byName.get('cents')).toMatchObject({ oneof: 'price', presence: true });
        expect(byName.get('sold')).toMatchObject({ oneof: null, presence: true });
        expect(byName.get('colour')).toMatchObject({ values: ['RED', 'BLUE'] });
    });
});
