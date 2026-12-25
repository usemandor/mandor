import { describe, expect, it } from 'vitest';

import { createLatestReadPerKey } from '../src/lib/latest-read-per-key.js';

describe('the latest read of each workspace', () => {
    it('is late once the same one is asked again, not once another is', () => {
        const ask = createLatestReadPerKey();
        const first = ask('a');
        const other = ask('b');

        expect(first()).toBe(true);

        const second = ask('a');

        expect([first(), second(), other()]).toEqual([false, true, true]);
    });
});
