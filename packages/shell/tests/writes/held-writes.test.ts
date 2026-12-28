import { failure, success } from '@mandor/ipc';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createHeldWrites } from '../../src/writes/held-writes.js';

function held() {
    const shown = new Map<string, string>();
    const write = vi.fn(() => Promise.resolve(success(undefined)));
    const writes = createHeldWrites<string, string>({ write, shown: (key) => shown.get(key) });

    return { shown, write, writes };
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('writes held until the typing stops', () => {
    it('sends the last text at once when asked to flush', async () => {
        const { write, writes } = held();

        writes.schedule('a', 'one', vi.fn());
        writes.schedule('a', 'two', vi.fn());

        await expect(writes.flush('a')).resolves.toBeNull();
        expect(write.mock.calls).toEqual([['a', 'two']]);
    });

    it('keeps what disk refused and tells why', async () => {
        const { write, writes } = held();
        const failed = vi.fn();

        write.mockResolvedValueOnce(failure('fs-full', 'no') as never);
        writes.schedule('a', 'one', failed);

        await expect(writes.flush('a')).resolves.toBe('one');
        expect(failed).toHaveBeenCalledWith('fs-full');

        writes.cancel('a');

        await expect(writes.flush('a')).resolves.toBeNull();
    });

    it('takes back a held write only while the screen still shows it', async () => {
        const { shown, write, writes } = held();

        shown.set('a', 'one');
        writes.schedule('a', 'one', vi.fn());
        writes.hold('a')();
        await writes.flush('a');

        expect(write).toHaveBeenCalledTimes(1);

        writes.schedule('a', 'two', vi.fn());

        const release = writes.hold('a');

        shown.set('a', 'three');
        release();
        await writes.flush('a');

        expect(write).toHaveBeenCalledTimes(1);
    });

    it('keeps a refusal across a hold', async () => {
        const { shown, write, writes } = held();

        write.mockResolvedValueOnce(failure('fs-full', 'no') as never);
        shown.set('a', 'one');
        writes.schedule('a', 'one', vi.fn());
        await writes.flush('a');
        writes.hold('a')();

        await expect(writes.flush('a')).resolves.toBe('one');
    });
});
