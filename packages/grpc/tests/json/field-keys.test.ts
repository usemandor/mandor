import { describe, expect, it } from 'vitest';

import { contractFromProto } from '../../src/contract/contract-from-proto.js';
import { roundTrip } from '../contract-of.js';

const TEXT = `
package t;
message Base { extensions 100 to 199; required string id = 1; }
extend Base { optional int32 extra_size = 100; }
`;

describe('proto2 fields', () => {
    const contract = contractFromProto([{ path: 'two.proto', text: TEXT }]);

    it('names an extension by its full name in brackets', () => {
        const json = { id: 'a', '[t.extra_size]': 4 };

        expect(roundTrip(contract, 't.Base', json)).toEqual(json);
    });

    it('suggests an extension by the key the encoder takes', () => {
        const { fields } = contract.describeMessage('t.Base');
        const example = contract.exampleInputOf('t.Base');
        const named = { name: '[t.extra_size]', protoName: '[t.extra_size]' };

        expect(fields).toContainEqual(expect.objectContaining(named));
        expect(example).toEqual({ id: '', '[t.extra_size]': 0 });
        expect(() => contract.encode('t.Base', JSON.stringify(example))).not.toThrow();
    });

    it('asks for what is required', () => {
        expect(() => contract.encode('t.Base', '{}')).toThrow('id: is required');
        expect(() => contract.encode('t.Base', '{"id": null}')).toThrow('id: is required');
    });
});
