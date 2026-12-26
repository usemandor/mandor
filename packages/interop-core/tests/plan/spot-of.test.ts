import { describe, expect, it } from 'vitest';

import { spotOf } from '../../src/plan/spot-of.js';

describe('spotOf', () => {
    it('tells two places of one route apart', () => {
        expect(spotOf({ place: 'item', route: 'a' })).not.toBe(
            spotOf({ place: 'folder', route: 'a' }),
        );
    });
});
