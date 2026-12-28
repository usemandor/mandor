import { describe, expect, it } from 'vitest';

import { documentJsonOf } from '../../src/format/document-json.js';
import { documentYamlOf } from '../../src/format/document-yaml.js';
import { ExactNumber, isExactNumber, longNumberOf } from '../../src/format/exact-number.js';

const LOSSY = [
    '12345678901234567890',
    '-9223372036854775807',
    '1e400',
    '0.12345678901234567890',
] as const;

describe('a number a double cannot hold', () => {
    it.each(LOSSY)('is told from the others: %s', (literal) => {
        expect(isExactNumber(literal)).toBe(false);
        expect(longNumberOf(literal)).toEqual(new ExactNumber(literal));
    });

    it.each(['2.50', '10E-1', '0.000000000000000001', '.5', '.inf', '007', '9007199254740991'])(
        'is not said of %s',
        (literal) => {
            expect(isExactNumber(literal)).toBe(true);
            expect(longNumberOf(literal)).toBeUndefined();
        },
    );

    it.each(['+9223372036854775807', '009223372036854775807', 'x'])(
        'is no number of a document when written %s',
        (text) => {
            expect(longNumberOf(text)).toBeUndefined();
        },
    );

    it('is written whole in a document, as JSON or as YAML', () => {
        const document = { a: new ExactNumber(LOSSY[1]) };

        expect(documentJsonOf(document)).toBe(`{\n  "a": ${LOSSY[1]}\n}\n`);
        expect(documentYamlOf(document)).toBe(`a: ${LOSSY[1]}\n`);
    });

    it('is its digits wherever a text is asked of it', () => {
        const number = new ExactNumber(LOSSY[0]);

        expect(String(number)).toBe(LOSSY[0]);
        expect(JSON.stringify([number])).toBe(`["${LOSSY[0]}"]`);
    });
});
