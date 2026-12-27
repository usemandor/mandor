import { describe, expect, it } from 'vitest';

import { trailNameOf } from '../../src/lib/trail-name-of.js';

describe('the name of a way walked through the documentation', () => {
    it('tells apart every page on the way, and is empty at the root', () => {
        expect(trailNameOf([])).toBe('');
        expect(trailNameOf([{ type: 'Query' }, { type: 'Query', field: 'hero' }])).toBe(
            'Query./Query.hero',
        );
    });
});
