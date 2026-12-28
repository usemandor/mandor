import { describe, expect, it } from 'vitest';

import { whenOf } from '../../src/lib/when-of.js';

const NOW = new Date(2026, 9, 7, 12, 0);

describe('when a side was written (conflict-when)', () => {
    it('names today and yesterday, and dates what is older', () => {
        expect(whenOf(new Date(2026, 9, 7, 0, 5).toISOString(), NOW, 'en').key).toBe('todayAt');
        expect(whenOf(new Date(2026, 9, 6, 23, 55).toISOString(), NOW, 'en').key).toBe(
            'yesterdayAt',
        );
        expect(whenOf(new Date(2026, 9, 1, 12, 0).toISOString(), NOW, 'en')).toMatchObject({
            key: 'onDayAt',
            day: 'Oct 1, 2026',
        });
    });
});
