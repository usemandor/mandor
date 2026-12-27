import { describe, expect, it } from 'vitest';

import {
    isJsonNumber,
    numberText,
    layoutJson,
    readJson,
    sameNumber,
} from '../../../src/renderer/response/lib/written-json.js';

describe('JSON read with its numbers as written (written-json)', () => {
    it.each([
        '1.10',
        '-0',
        '-0.0',
        '1e2',
        '1E+2',
        '0.0000001',
        '0.1000000000000000055',
        '1234567890123456789',
        '1000000000000000000000',
    ])('keeps %s as written, wherever it stands', (written) => {
        expect(numberText(readJson(written))).toBe(written);
        expect(layoutJson(readJson(`{"a":[${written} ,\n${written}]}`))).toBe(
            `{\n  "a": [\n    ${written},\n    ${written}\n  ]\n}`,
        );
    });

    it('reads a number that comes back as written as a number', () => {
        expect(readJson('[1,-2.5,0,123456789012345]')).toEqual([1, -2.5, 0, 123456789012345]);
    });

    it('leaves alone what looks like a number inside a string or a name', () => {
        const text = '{"1.10":"a \\" 2.50","b\\\\":"3.0,","c":"-0"}';

        expect(readJson(text)).toEqual(JSON.parse(text));
    });

    it.each(['{1.50: 1}', '[01.50]', '[1.50 2.0]', '[1.]', '{"a":1.50', '"abc 1.0'])(
        'refuses %s as the parser does',
        (text) => {
            expect(() => readJson(text)).toThrow(SyntaxError);
        },
    );

    it('tells a number from a text that spells one', () => {
        expect(isJsonNumber(readJson('1.10'))).toBe(true);
        expect(isJsonNumber(readJson('7'))).toBe(true);
        expect(isJsonNumber(readJson('"1.10"'))).toBe(false);
        expect(isJsonNumber(readJson('"~1.10"'))).toBe(false);
    });

    it.each([
        ['1.10', '1.1', true],
        ['100', '1e2', true],
        ['1250e-2', '12.50', true],
        ['-0', '0', true],
        ['1e400', '1e401', false],
        ['9007199254740993', '9007199254740992', false],
        ['-1.0', '1.0', false],
    ])('takes %s and %s for the same number: %s', (left, right, same) => {
        expect(sameNumber(readJson(left), readJson(right))).toBe(same);
    });
});
