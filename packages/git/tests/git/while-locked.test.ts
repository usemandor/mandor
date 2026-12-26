import { describe, expect, it, vi } from 'vitest';

import { whileLocked } from '../../src/git/while-locked.js';

const LOCKED = new Error("fatal: Unable to create '/repo/.git/index.lock': File exists.");

describe('a git call that meets the index held by another writer', () => {
    it('is asked again until the other writer lets go', async () => {
        const call = vi
            .fn<() => Promise<string>>()
            .mockRejectedValueOnce(LOCKED)
            .mockRejectedValueOnce(LOCKED)
            .mockResolvedValue('saved');

        await expect(whileLocked(call, [1, 1, 1])).resolves.toBe('saved');
        expect(call).toHaveBeenCalledTimes(3);
    });

    it('gives up once a lock outlasts every wait, with what git said', async () => {
        const call = vi.fn<() => Promise<string>>().mockRejectedValue(LOCKED);

        await expect(whileLocked(call, [1, 1])).rejects.toBe(LOCKED);
        expect(call).toHaveBeenCalledTimes(3);
    });

    it('asks once when git refused for another reason', async () => {
        const refused = new Error('fatal: not a git repository');
        const call = vi.fn<() => Promise<string>>().mockRejectedValue(refused);

        await expect(whileLocked(call)).rejects.toBe(refused);
        expect(call).toHaveBeenCalledTimes(1);
    });
});
