import { describe, expect, it } from 'vitest';

import { heldSpill } from '../../src/body/held-spill.js';
import type { SyncResponse } from '../../src/response/sync-response.js';
import { response } from '../support/cookie-fixtures.js';
import { memorySpill, type MemorySpill } from '../support/memory-spill.js';

/** A spilled body read whole: what a hop leaves before anybody knows whether it is the answer. */
async function spilledHop(spill: MemorySpill) {
    const held = heldSpill({ thresholdBytes: 4, open: () => Promise.resolve(spill) });
    const open = await held.port.open();

    await open.write(Buffer.from('a body'));
    const ref = await open.finish('hash');
    const answered: SyncResponse = {
        ...response(200),
        body: { kind: 'spilled', ref, bytes: 6, sha256: 'hash' },
    };

    return { held, answered };
}

describe('the spill held until the answer of a send is known', () => {
    it('files the body of the answer and names it there', async () => {
        const spill = memorySpill();
        const { held, answered } = await spilledHop(spill);

        expect(spill.finished()).toBe(false);

        const filed = await held.file(answered);

        expect(filed.body).toMatchObject({ kind: 'spilled', ref: 'spill-ref' });
        expect(spill.finished()).toBe(true);

        await held.drop();

        expect(spill.aborted()).toBe(false);
    });

    it('discards the body of a hop that is not the answer', async () => {
        const spill = memorySpill();
        const { held } = await spilledHop(spill);

        await held.drop();

        expect(spill.written().toString()).toBe('a body');
        expect(spill.finished()).toBe(false);
        expect(spill.aborted()).toBe(true);
    });

    it('leaves a body the disk would not file to be discarded', async () => {
        const spill = memorySpill();
        const { held, answered } = await spilledHop({
            ...spill,
            finish: () => Promise.reject(new Error('disk full')),
        });

        await expect(held.file(answered)).rejects.toThrow('disk full');
        await held.drop();

        expect(spill.aborted()).toBe(true);
    });

    it('answers a body that stayed in memory as it is', async () => {
        const held = heldSpill({ thresholdBytes: 4, open: () => Promise.resolve(memorySpill()) });
        const inline = response(200);

        await expect(held.file(inline)).resolves.toBe(inline);
    });
});
