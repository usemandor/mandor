import { describe, expect, it, vi } from 'vitest';

import { madeOnce } from '../../src/dynamic/made-once.js';

describe('a value made once', () => {
    it('is made on the first read and answered again afterwards, even an empty one', () => {
        const make = vi.fn(() => '');
        const read = madeOnce(make);

        expect(make).not.toHaveBeenCalled();
        expect(read()).toBe('');
        expect(read()).toBe('');
        expect(make).toHaveBeenCalledOnce();
    });
});
