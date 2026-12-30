import { loadSchemaChecker } from '@mandor/validate';
import { beforeAll, describe, expect, it } from 'vitest';

import { unusableIn } from '../../src/lib/unusable-in.js';

const CALLS = '{"anyOf": [{"$ref": "Card"}, {"$ref": "Money"}]}';

beforeAll(async () => {
    await loadSchemaChecker();
});

describe('the called models that cannot be used', () => {
    it('are those whose schema has an error', () => {
        const schemas = { Card: '{"type": "nothing"}', Money: '{"type": "number"}' };

        expect([...unusableIn(schemas)(CALLS)]).toEqual(['Card']);
    });

    it('are none while the models are not read', () => {
        expect(unusableIn(null)(CALLS).size).toBe(0);
    });

    it('are judged by one reader for each read of the models', () => {
        const schemas = { Money: '{"type": "number"}' };

        expect(unusableIn(schemas)).toBe(unusableIn(schemas));
        expect(unusableIn({ ...schemas })).not.toBe(unusableIn(schemas));
    });
});
