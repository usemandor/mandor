import { describe, expect, it } from 'vitest';

import { contractOf } from '../contract-of.js';

const CONTRACT = contractOf(`
message M {
  M child = 1;
  repeated M parts = 2;
  map<string, M> by_name = 3;
  int32 plain = 4;
  oneof pick { int32 left = 5; }
}
`);

describe('which fields have presence', () => {
    it('tells a message and a oneof member apart from their default, not a list or a map', () => {
        const { fields } = CONTRACT.describeMessage('t.M');

        expect(Object.fromEntries(fields.map((field) => [field.name, field.presence]))).toEqual({
            child: true,
            parts: false,
            byName: false,
            plain: false,
            left: true,
        });
    });
});
