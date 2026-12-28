import { beforeAll, describe, expect, it } from 'vitest';

import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import { drawnPattern } from '../../src/schema-to-value/drawn-pattern.js';
import { mulberry32 } from '../../src/schema-to-value/random.js';
import { refusedSamples } from '../support/refused-samples.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

describe('a string drawn of a pattern', () => {
    it.each([
        '^\\p{L}+$',
        '^[\\p{L} ]{2,20}$',
        '^\\p{Lu}\\p{Ll}+ \\p{Nd}{3}$',
        '^\\p{Script=Greek}{3}$',
        '^[áé]{3}ñ$',
    ])('meets %s', (pattern) => {
        expect(refusedSamples({ type: 'string', pattern })).toEqual([]);
    });

    it('answers none for a text that is no pattern', () => {
        expect(drawnPattern('(', mulberry32(1), { min: 0, max: 9 })).toBeUndefined();
    });
});
