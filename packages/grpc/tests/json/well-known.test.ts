import { describe, expect, it } from 'vitest';

import { isSpecialJson } from '../../src/json/well-known.js';
import { contractOf, roundTrip } from '../contract-of.js';

const CONTRACT = contractOf(`
import "google/protobuf/any.proto";
import "google/protobuf/timestamp.proto";
import "google/protobuf/duration.proto";
import "google/protobuf/field_mask.proto";
import "google/protobuf/struct.proto";
import "google/protobuf/wrappers.proto";

message M {
  google.protobuf.Any any = 1;
  google.protobuf.Timestamp at = 2;
  google.protobuf.Duration wait = 3;
  google.protobuf.FieldMask mask = 4;
  google.protobuf.Struct bag = 5;
  google.protobuf.Value value = 6;
  google.protobuf.ListValue list = 7;
  google.protobuf.Int64Value count = 8;
  google.protobuf.BytesValue raw = 9;
  google.protobuf.StringValue word = 10;
  repeated google.protobuf.Value values = 11;
}
message Box { string label = 1; }
`);

describe('the well known types', () => {
    it('travel in their own JSON form', () => {
        const json = {
            at: '2026-01-02T03:04:05.000000006Z',
            wait: '-1.500s',
            mask: 'unitCode,a.b',
            bag: { a: [1, true, null, { b: 'c' }] },
            value: null,
            list: [1],
            count: '9223372036854775807',
            raw: 'aGk=',
            word: 'w',
            values: [null, 2],
        };

        expect(roundTrip(CONTRACT, 't.M', json)).toEqual(json);
    });

    it('read a long integer in a Struct as the double it is', () => {
        const bytes = CONTRACT.encode('t.M', '{"bag": {"n": 10000000000000000000, "a": [1]}}');

        const set = CONTRACT.decode('t.M', bytes, { includeDefaults: false });

        expect(set).toEqual({ bag: { n: 1e19, a: [1] } });
    });

    it('name the path of what does not fit', () => {
        expect(() => CONTRACT.encode('t.M', '{"at": "yesterday"}')).toThrow(
            'at: invalid timestamp: "yesterday"',
        );
        expect(() => CONTRACT.encode('t.M', '{"raw": "!"}')).toThrow('raw: is not base64');
        expect(() => CONTRACT.encode('t.M', '{"word": 99999999999999999999}')).toThrow(
            'word: expected string',
        );
    });

    it('are the google types with a form of their own', () => {
        expect(isSpecialJson('.google.protobuf.UInt32Value')).toBe(true);
        expect(isSpecialJson('.google.protobuf.Empty')).toBe(false);
        expect(isSpecialJson('.google.protobuf.EnumValue')).toBe(false);
        expect(isSpecialJson('.google.protobuf.FieldValue')).toBe(false);
        expect(isSpecialJson('.t.Value')).toBe(false);
    });
});
