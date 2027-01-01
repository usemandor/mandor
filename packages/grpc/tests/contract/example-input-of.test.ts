import { describe, expect, it } from 'vitest';

import { contractOf, roundTrip } from '../contract-of.js';

const CONTRACT = contractOf(`
import "google/protobuf/any.proto";
import "google/protobuf/timestamp.proto";
import "google/protobuf/duration.proto";
import "google/protobuf/field_mask.proto";
import "google/protobuf/struct.proto";
import "google/protobuf/wrappers.proto";

message All {
  bool flag = 1;
  string text = 2;
  bytes raw = 3;
  int64 big = 4;
  double ratio = 5;
  Colour colour = 6;
  google.protobuf.NullValue nothing = 7;
  Node node = 8;
  repeated Node nodes = 9;
  repeated string names = 10;
  map<string, Node> by_name = 11;
  oneof either { string left = 12; string right = 13; }
  google.protobuf.Any any = 14;
  google.protobuf.Timestamp at = 15;
  google.protobuf.Duration wait = 16;
  google.protobuf.FieldMask mask = 17;
  google.protobuf.Struct bag = 18;
  google.protobuf.Value value = 19;
  google.protobuf.ListValue list = 20;
  google.protobuf.Int64Value boxed = 21;
  google.protobuf.BoolValue maybe = 22;
}
enum Colour { RED = 0; BLUE = 1; }
message Node { Node next = 1; }
message A0 { A1 a = 1; } message A1 { A2 a = 1; } message A2 { A3 a = 1; }
message A3 { A4 a = 1; } message A4 { A5 a = 1; } message A5 { A6 a = 1; }
message A6 { string end = 1; }
`);

describe('an example of the input', () => {
    it('shows every field with its empty value, and can be sent as it is', () => {
        const example = CONTRACT.exampleInputOf('t.All');

        expect(example).toEqual({
            flag: false,
            text: '',
            raw: '',
            big: '0',
            ratio: 0,
            colour: 'RED',
            nothing: null,
            node: { next: {} },
            nodes: [{ next: {} }],
            names: [],
            byName: {},
            left: '',
            any: {},
            at: '1970-01-01T00:00:00Z',
            wait: '0s',
            mask: '',
            bag: {},
            value: null,
            list: [],
            boxed: '0',
            maybe: false,
        });
        expect(() => roundTrip(CONTRACT, 't.All', example)).not.toThrow();
    });

    it('stops a deep chain of messages instead of growing without end', () => {
        expect(CONTRACT.exampleInputOf('t.A0')).toEqual({
            a: { a: { a: { a: { a: { a: {} } } } } },
        });
    });
});
