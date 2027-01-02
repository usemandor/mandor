import { contractFromProto } from '../../src/contract/contract-from-proto.js';
import { describe, expect, it } from 'vitest';

import { MessageError } from '../../src/json/message-error.js';
import { contractOf, roundTrip } from '../contract-of.js';

const CONTRACT = contractOf(`
message M {
  int32 small = 1;
  int64 big = 2;
  uint64 huge = 3;
  double ratio = 4;
  string unit_code = 5;
  bytes raw = 6;
  Colour colour = 7;
  M child = 8;
  repeated M children = 9;
  repeated int32 numbers = 10;
  map<string, M> by_name = 11;
  map<int64, string> by_id = 12;
  map<bool, int32> by_flag = 13;
  oneof either { string left = 14; int32 right = 15; }
  repeated Colour colours = 16;
}
enum Colour { RED = 0; BLUE = 1; }
`);

function failureOf(json: string): string {
    try {
        CONTRACT.encode('t.M', json);
    } catch (error) {
        expect(error).toBeInstanceOf(MessageError);

        return (error as MessageError).message;
    }

    return 'accepted';
}

describe('writing a message from JSON', () => {
    it('accepts the JSON name and the proto name, and writes the JSON one', () => {
        expect(roundTrip(CONTRACT, 't.M', { unit_code: 'a' })).toEqual({ unitCode: 'a' });
        expect(roundTrip(CONTRACT, 't.M', { unitCode: 'a' })).toEqual({ unitCode: 'a' });
    });

    it('keeps every digit of a 64 bit integer, quoted or not', () => {
        const text = '{"big": -9223372036854775808, "huge": "18446744073709551615"}';

        const bytes = CONTRACT.encode('t.M', text);

        expect(CONTRACT.decode('t.M', bytes, { includeDefaults: false })).toEqual({
            big: '-9223372036854775808',
            huge: '18446744073709551615',
        });
    });

    it('keeps them too when the integer is written with a zero fraction', () => {
        const bytes = CONTRACT.encode('t.M', '{"big": 9007199254740993.0}');

        expect(CONTRACT.decode('t.M', bytes, { includeDefaults: false })).toEqual({
            big: '9007199254740993',
        });
    });

    it('reads a long integer as a double where the field is one', () => {
        const bytes = CONTRACT.encode('t.M', '{"ratio": 10000000000000000000}');

        expect(CONTRACT.decode('t.M', bytes, { includeDefaults: false })).toEqual({ ratio: 1e19 });
    });

    it('takes maps, lists, enums, bytes and a null that unsets', () => {
        const json = {
            raw: 'aGk',
            colour: 1,
            colours: ['RED', 'BLUE'],
            numbers: [1, '2'],
            byName: { a: { small: 1 } },
            byId: { '9223372036854775807': 'x' },
            byFlag: { true: 1 },
            child: null,
            left: null,
            right: 0,
        };

        expect(roundTrip(CONTRACT, 't.M', json)).toEqual({
            raw: 'aGk=',
            colour: 'BLUE',
            colours: ['RED', 'BLUE'],
            numbers: [1, 2],
            byName: { a: { small: 1 } },
            byId: { '9223372036854775807': 'x' },
            byFlag: { true: 1 },
            right: 0,
        });
    });

    it('reads a blank text as the empty message', () => {
        expect(CONTRACT.encode('t.M', '  \n')).toHaveLength(0);
    });

    it('names the path of what does not fit', () => {
        const cases: [string, string][] = [
            ['{"nope": 1}', 'nope: is not a field of t.M'],
            ['{"child": {"nope": null}}', 'child.nope: is not a field of t.M'],
            ['{"children": [{}, {"nope": 1}]}', 'children[1].nope: is not a field of t.M'],
            ['{"byName": {"a": {"small": "x"}}}', 'byName["a"].small: invalid integer: "x"'],
            ['{"small": 2147483648}', 'small: out of range for int32: 2147483648'],
            ['{"small": 99999999999999999999}', 'small: out of range for int32'],
            ['{"unitCode": 99999999999999999999}', 'unitCode: expected string'],
            ['{"numbers": [1, null]}', 'numbers[1]: null element: null'],
            ['{"numbers": 1}', 'numbers: expected a list'],
            ['{"children": [null]}', 'children[0]: expected an object'],
            ['{"child": 1}', 'child: expected an object'],
            ['{"byName": []}', 'byName: expected an object'],
            ['{"colours": ["PINK"]}', 'colours[0]: unknown enum value'],
            ['{"raw": "AA==zz"}', 'raw: is not base64'],
            ['{"raw": "A"}', 'raw: is not base64'],
            ['{"byId": {"x": "y"}}', 'byId["x"]: invalid int64 map key'],
            ['{"byId": {"1": "a", "01": "b"}}', 'byId: duplicate map key'],
            [
                '{"left": "a", "right": 1}',
                'right: cannot be set with "left": both are oneof either',
            ],
            ['{"unitCode": "a", "unit_code": "b"}', 'unit_code: names a field that another key'],
            ['{"small": 1, "small": 2}', 'the key "small" is written twice in one object'],
            ['[1]', 'expected an object'],
            ['{', 'JSON'],
        ];

        for (const [json, message] of cases) {
            expect(failureOf(json)).toContain(message);
        }
    });

    it('does not call two objects with the same key a repeated one', () => {
        expect(failureOf('{"child": {"small": 1}, "small": 2}')).toBe('accepted');
    });

    it('refuses a nesting no decoder would read back', () => {
        const json = `${'{"child":'.repeat(101)}{}${'}'.repeat(101)}`;

        expect(failureOf(json)).toContain('nested too deeply');
    });
});

describe('a required field named like something every object has', () => {
    it('is still missed when it is not written', () => {
        const text = 'syntax = "proto2"; message M { required int32 toString = 1; }';
        const contract = contractFromProto([{ path: 'm.proto', text }]);

        expect(() => contract.encode('M', '{}')).toThrow('toString: is required');
    });
});
