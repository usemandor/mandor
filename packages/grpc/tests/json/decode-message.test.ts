import { describe, expect, it } from 'vitest';

import { contractOf, roundTrip } from '../contract-of.js';

const CONTRACT = contractOf(`
import "google/protobuf/any.proto";
import "google/protobuf/duration.proto";
message M {
  google.protobuf.Any any = 1;
  repeated google.protobuf.Any many = 2;
  map<string, google.protobuf.Any> by_name = 3;
  map<int64, google.protobuf.Any> by_id = 4;
  M child = 5;
  string name = 6;
  Colour colour = 7;
}
enum Colour { RED = 0; BLUE = 1; }
message Box { string label = 1; }
message Holder { string type_url = 1; bytes value = 2; }
message Fake { Holder any = 1; }
`);

const BOX = { '@type': 'type.googleapis.com/t.Box', label: 'a' };
const DURATION = { '@type': 'x/google.protobuf.Duration', value: '3s' };

const SET = { includeDefaults: false };

/** The bytes of `M { any: { type_url, value } }`, written as a plain message of the same shape. */
function withAny(typeUrl: string, value: string): Uint8Array {
    return CONTRACT.encode('t.Fake', JSON.stringify({ any: { typeUrl, value } }));
}

describe('reading a message', () => {
    it('opens an Any wherever it sits', () => {
        const json = {
            any: DURATION,
            many: [BOX],
            byName: { a: BOX },
            byId: { '-9007199254740993': BOX },
            child: { child: { any: BOX }, name: 'n' },
            name: 'top',
            colour: 'BLUE',
        };

        expect(roundTrip(CONTRACT, 't.M', json)).toEqual(json);
    });

    it('leaves out what was not set', () => {
        expect(roundTrip(CONTRACT, 't.M', { many: [], byName: {}, name: '' })).toEqual({});
    });

    it('shows an Any the contract has no type for as its bytes', () => {
        expect(CONTRACT.decode('t.M', withAny('x/t.Unknown', 'aGk='), SET)).toEqual({
            any: { '@type': 'x/t.Unknown', value: 'aGk=' },
        });
        expect(CONTRACT.decode('t.M', withAny('', 'aGk='), SET)).toEqual({
            any: { '@type': '', value: 'aGk=' },
        });
    });

    it('gives the number of an enum value the contract does not name', () => {
        expect(CONTRACT.decode('t.M', new Uint8Array([0x38, 0x07]), SET)).toEqual({ colour: 7 });
    });

    it('throws on bytes that are not the message', () => {
        expect(() => CONTRACT.decode('t.M', new Uint8Array([0x0a, 0x7f]))).toThrow();
    });
});
