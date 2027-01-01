import { describe, expect, it } from 'vitest';

import { assertUniqueKeys } from '../../src/json/assert-unique-keys.js';
import { base64Bytes, isBase64 } from '../../src/json/base64-bytes.js';
import { BigLiteral } from '../../src/json/big-literal.js';
import { coerceScalar } from '../../src/json/coerce-scalar.js';
import { decodeMessage } from '../../src/json/decode-message.js';
import { defaultOf } from '../../src/json/default-of.js';
import { encodeMessage } from '../../src/json/encode-message.js';
import { inputKeys, jsonKey } from '../../src/json/field-keys.js';
import { fieldPresence } from '../../src/json/field-presence.js';
import { judge } from '../../src/json/judge.js';
import { normaliseAny } from '../../src/json/normalise-any.js';
import { MessageError } from '../../src/json/message-error.js';
import { normaliseMessage } from '../../src/json/normalise-message.js';
import { parseJsonText } from '../../src/json/parse-json-text.js';
import { plainNumbers } from '../../src/json/plain-numbers.js';
import { requireObject } from '../../src/json/require-object.js';
import { parseFiles } from '../../src/contract/parse-files.js';

const TYPE = parseFiles([
    { path: 'm.proto', text: 'syntax = "proto3"; message M { int32 n = 1; }' },
]).lookupType('M');

describe('parseJsonText', () => {
    it('reads a blank text as an empty object and keeps long integers whole', () => {
        expect(parseJsonText('  ')).toEqual({});
        expect(parseJsonText('{"a": 12345678901234567890}')).toEqual({
            a: new BigLiteral('12345678901234567890'),
        });
        expect(parseJsonText('{"a": 1.5e300}')).toEqual({ a: 1.5e300 });
        expect(() => parseJsonText('{')).toThrow(MessageError);
    });
});

describe('assertUniqueKeys', () => {
    it('tells a key written twice in one object from one in another', () => {
        expect(() => {
            assertUniqueKeys('{"a": {"a": 1}, "b": [{"a": 2}, {"a": ":{}"}]}');
        }).not.toThrow();
        expect(() => {
            assertUniqueKeys('{"a": 1, "\\u0061": 2}');
        }).toThrow('written twice');
    });
});

describe('base64', () => {
    it('refuses what a decoder would quietly cut short', () => {
        expect(isBase64('AAE=')).toBe(true);
        expect(isBase64('a')).toBe(false);
        expect(base64Bytes('AA==BB')).toBeUndefined();
        expect(base64Bytes('AAE')).toEqual(Buffer.from([0, 1]));
    });
});

describe('coerceScalar and plainNumbers', () => {
    it('gives a long integer the form its field reads', () => {
        const big = new BigLiteral('9007199254740993');

        expect(coerceScalar('int64', big, [])).toBe('9007199254740993');
        expect(coerceScalar('string', big, [])).toBe(9007199254740992);
        expect(plainNumbers({ a: [big, null, 'x'] })).toEqual({
            a: [9007199254740992, null, 'x'],
        });
        expect(() => coerceScalar('bytes', '!', ['.b'])).toThrow('b: is not base64');
    });
});

describe('requireObject and judge', () => {
    it('name the path of what does not fit', () => {
        expect(requireObject({}, [])).toEqual({});
        expect(() => requireObject([], ['.a'])).toThrow('a: expected an object');
        expect(() => judge(TYPE, { n: 'x' }, ['.n'])).toThrow(/^n: /);
        expect(() => normaliseMessage(TYPE, { m: 1 }, [])).toThrow('m: is not a field of M');
    });

    it('stops at a depth no message reaches', () => {
        const path = Array.from({ length: 101 }, () => '.a');

        expect(() => normaliseMessage(TYPE, {}, path)).toThrow('is nested too deeply');
    });
});

describe('a field by itself', () => {
    const type = parseFiles([
        {
            path: 'f.proto',
            text: 'syntax = "proto3"; message F { int64 big_one = 1; optional int32 o = 2; repeated F more = 3; }',
        },
    ]).lookupType('F');
    const { bigOne, o, more } = type.fields;

    it('has its keys, its default and its presence', () => {
        expect([bigOne, o, more].map((field) => field && jsonKey(field))).toEqual([
            'bigOne',
            'o',
            'more',
        ]);
        expect(bigOne && inputKeys(bigOne)).toContain('big_one');
        expect([bigOne, more].map((field) => field && defaultOf(field))).toEqual(['0', []]);
        expect([bigOne, o, more].map((field) => field && fieldPresence(field))).toEqual([
            false,
            true,
            false,
        ]);
    });
});

describe('encodeMessage and decodeMessage', () => {
    it('go from text to bytes and back', () => {
        const bytes = encodeMessage(TYPE, '{"n": 3}');

        expect(decodeMessage(TYPE, bytes)).toEqual({ n: 3 });
        expect(decodeMessage(TYPE, encodeMessage(TYPE, ''), { includeDefaults: false })).toEqual(
            {},
        );
    });

    it('asks an Any for an object that says its type', () => {
        const normalise = (_type: unknown, value: unknown) => value;

        expect(normaliseAny(TYPE, {}, [], normalise)).toEqual({});
        expect(() => normaliseAny(TYPE, { a: 1 }, ['.x'], normalise)).toThrow('x: needs "@type"');
    });
});
