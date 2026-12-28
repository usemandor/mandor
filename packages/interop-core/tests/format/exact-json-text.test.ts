import { describe, expect, it } from 'vitest';

import { exactJsonText } from '../../src/format/exact-json-text.js';
import { ExactNumber } from '../../src/format/exact-number.js';

const VALUE = {
    a: [1, 'b', null, true, undefined, []],
    b: { c: {}, d: undefined, 'e"': 'ñ\n' },
    f: Number.NaN,
};

describe('a value written as JSON', () => {
    it.each(['', '  ', '    '])('reads as JSON.stringify writes it, indented by %j', (indent) => {
        expect(exactJsonText(VALUE, indent)).toBe(JSON.stringify(VALUE, null, indent));
    });

    it('writes a long number as a number', () => {
        expect(exactJsonText({ a: new ExactNumber('9223372036854775807') })).toBe(
            '{"a":9223372036854775807}',
        );
    });

    it('is null where there is nothing to say', () => {
        expect(exactJsonText(undefined)).toBe('null');
    });
});
