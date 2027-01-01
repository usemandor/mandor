import { describe, expect, it } from 'vitest';

import { contractOf } from '../contract-of.js';

const CONTRACT = contractOf(`
import "google/protobuf/struct.proto";
message M {
  string name = 1;
  bytes raw = 2;
  bool on = 3;
  int32 small = 4;
  int64 big = 5;
  uint64 unsigned = 6;
  double ratio = 7;
  Colour colour = 8;
  google.protobuf.NullValue nothing = 9;
  repeated string tags = 10;
  repeated M parts = 11;
  map<string, int32> counts = 12;
  map<string, M> by_name = 13;
  optional int32 maybe = 14;
  oneof pick { string left = 15; int32 right = 16; }
  M child = 17;
}
enum Colour { RED = 0; BLUE = 1; }
`);

const DEFAULTS = {
    name: '',
    raw: '',
    on: false,
    small: 0,
    big: '0',
    unsigned: '0',
    ratio: 0,
    colour: 'RED',
    nothing: null,
    tags: [],
    parts: [],
    counts: {},
    byName: {},
};

describe('the fields that hold their default', () => {
    it('are written unless the person turns them off', () => {
        const bytes = CONTRACT.encode('t.M', '{}');

        expect(CONTRACT.decode('t.M', bytes)).toStrictEqual(DEFAULTS);
        expect(CONTRACT.decode('t.M', bytes, { includeDefaults: false })).toStrictEqual({});
    });

    it('are written inside every message that was set', () => {
        const bytes = CONTRACT.encode('t.M', '{"child": {}, "byName": {"a": {}}}');

        expect(CONTRACT.decode('t.M', bytes)).toStrictEqual({
            ...DEFAULTS,
            child: DEFAULTS,
            byName: { a: DEFAULTS },
        });
    });

    it('never stand for a field the wire tells apart from its default', () => {
        const bytes = CONTRACT.encode('t.M', '{"maybe": 0, "right": 0}');

        expect(CONTRACT.decode('t.M', bytes)).toStrictEqual({ ...DEFAULTS, maybe: 0, right: 0 });
    });

    it('include a default the sender put on the wire', () => {
        // Field 4, value 0: a canonical writer leaves it out, not every writer is one.
        expect(CONTRACT.decode('t.M', new Uint8Array([0x20, 0x00]))).toStrictEqual(DEFAULTS);
    });
});
