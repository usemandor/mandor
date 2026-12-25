import { describe, expect, it } from 'vitest';

import { createLatestReadByKey } from '../../../src/renderer/composer/latest-read-by-key.js';

describe('the read asked for last of each thing (latest-read-by-key)', () => {
    it('outdates the earlier read of the same key, and no other', () => {
        const turnOf = createLatestReadByKey();
        const first = turnOf('alpha');
        const other = turnOf('beta');
        const second = turnOf('alpha');

        expect(first()).toBe(false);
        expect(second()).toBe(true);
        expect(other()).toBe(true);
    });
});
