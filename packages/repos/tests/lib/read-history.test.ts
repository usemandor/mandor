import { failure, success, type ChangeList } from '@mandor/ipc';
import { describe, expect, it, vi } from 'vitest';

import { readFromTop } from '../../src/lib/read-history.js';
import { changeOf } from '../support/change-fixtures.js';

function pageOf(id: string, more: boolean): ChangeList {
    const head = 'a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0';

    return { changes: [changeOf({ id })], next: more ? { head, skip: 1 } : null, pending: null };
}

describe('the history read from its newest change (readFromTop)', () => {
    it('stops at what is wanted or at its end', async () => {
        const ask = vi.fn().mockImplementation(() => Promise.resolve(success(pageOf('one', true))));

        await expect(readFromTop(ask, 3, () => true)).resolves.toHaveProperty('changes.length', 3);
        ask.mockImplementation(() => Promise.resolve(success(pageOf('one', false))));
        await expect(readFromTop(ask, 3, () => true)).resolves.toHaveProperty('changes.length', 1);
    });

    it('gives nothing when the first page fails, and what it had when a later one does', async () => {
        const refused = failure('fs-read', 'no');
        const ask = vi.fn().mockResolvedValue(refused);

        await expect(readFromTop(ask, 3, () => true)).resolves.toBeNull();
        ask.mockResolvedValueOnce(success(pageOf('one', true)));
        await expect(readFromTop(ask, 3, () => true)).resolves.toHaveProperty('changes.length', 1);
    });
});
