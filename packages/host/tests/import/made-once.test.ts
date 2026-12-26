import { describe, expect, it, vi } from 'vitest';

import { madeOnce } from '../../src/import/made-once.js';

describe('what is made once', () => {
    it('is made when first asked for, and is the same for all who ask', async () => {
        const make = vi.fn(() => Promise.resolve({}));
        const made = madeOnce(make);

        expect(make).not.toHaveBeenCalled();

        const [one, other] = await Promise.all([made(), made()]);

        expect(other).toBe(one);
        await expect(made()).resolves.toBe(one);
        expect(make).toHaveBeenCalledTimes(1);
    });

    it('is made again when it could not be made', async () => {
        const make = vi.fn(() => Promise.resolve('there')).mockRejectedValueOnce(new Error('no'));
        const made = madeOnce(make);

        await expect(made()).rejects.toThrow('no');
        await expect(made()).resolves.toBe('there');
    });
});
