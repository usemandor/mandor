import { CHANNELS } from '@mandor/ipc';
import { MIB_BYTES } from '@mandor/schema';
import { PICK_LIMITS } from '@mandor/store-fs';
import { afterEach, describe, expect, it } from 'vitest';

import {
    importReadMsInForce,
    importSizesInForce,
    limitsInForce,
    setLimitsInForce,
} from '../../src/limits/limits-in-force.js';
import { registerLimitsHandlers } from '../../src/limits/limits.handlers.js';
import { spyIpc } from '../../src/testing/handler-harness.js';

const CHOSEN = {
    importFileMb: 500,
    importBatchMb: 4096,
    importReadSeconds: 180,
    schemaMb: 64,
    searchFileMb: 10,
    searchResults: 2500,
    compareMb: 5,
};

afterEach(() => {
    setLimitsInForce(null);
});

describe('the limits main holds to', () => {
    it('are what Mandor ships until a window says otherwise', () => {
        expect(limitsInForce()).toEqual({
            importFileMb: 256,
            importBatchMb: 1024,
            importReadSeconds: 60,
            schemaMb: 16,
            searchFileMb: 1,
            searchResults: 500,
            compareMb: 2,
        });
    });

    it('are what the window hands over', async () => {
        const ipc = spyIpc();

        registerLimitsHandlers(ipc);
        const answer = await ipc.call(CHANNELS.limitsConfigure, CHOSEN);

        expect(answer).toEqual({ ok: true, value: {} });
        expect(limitsInForce()).toEqual(CHOSEN);
    });

    it('are for an import those of a command, until a window says otherwise', () => {
        expect(importSizesInForce()).toEqual(PICK_LIMITS);
        expect(importReadMsInForce()).toBe(60_000);

        setLimitsInForce(CHOSEN);

        expect(importSizesInForce()).toEqual({
            fileBytes: 500 * MIB_BYTES,
            totalBytes: 4096 * MIB_BYTES,
        });
        expect(importReadMsInForce()).toBe(180_000);
    });

    it('stay as they were when the request is not one', async () => {
        const ipc = spyIpc();

        registerLimitsHandlers(ipc);
        const answer = await ipc.call(CHANNELS.limitsConfigure, { ...CHOSEN, schemaMb: 0 });

        expect(answer).toMatchObject({ ok: false, error: { code: 'bad-request' } });
        expect(limitsInForce().schemaMb).toBe(16);
    });

    it('leave no handler behind', () => {
        const ipc = spyIpc();

        registerLimitsHandlers(ipc)();

        expect(ipc.registered()).toEqual([]);
    });
});
