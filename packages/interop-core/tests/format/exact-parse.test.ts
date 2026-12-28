import { describe, expect, it } from 'vitest';

import { ExactNumber } from '../../src/format/exact-number.js';
import { exactParse } from '../../src/format/exact-parse.js';

const LONG = '9223372036854775807';

describe('a JSON text read with its long numbers', () => {
    it('holds each as written, and every other value as JSON.parse does', () => {
        expect(exactParse(`{"a":${LONG},"b":-${LONG},"c":[2.50,"${LONG}"]}`)).toEqual({
            a: new ExactNumber(LONG),
            b: new ExactNumber(`-${LONG}`),
            c: [2.5, LONG],
        });
    });

    it('tells every key to whoever asks', () => {
        const keys: string[] = [];

        exactParse('{"a":{"b":1}}', (key) => keys.push(key));

        expect(keys).toEqual(['b', 'a', '']);
    });

    it.each(['{ "id": {{id}} }', '', `{"a":0${LONG}}`])('refuses %j, which is no JSON', (text) => {
        expect(() => exactParse(text)).toThrow(SyntaxError);
    });
});
