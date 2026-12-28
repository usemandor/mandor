import { describe, expect, it } from 'vitest';

import type { LimitsArea } from '../../src/bridge/limits-area.js';
import { success } from '../../src/result/success.js';

describe('LimitsArea', () => {
    /** The double implements the contract: a method added to the area stops this from compiling. */
    it('takes every limit main holds to at once, and answers with a Result', async () => {
        const area: LimitsArea = { configure: () => Promise.resolve(success({})) };

        await expect(
            area.configure({
                importFileMb: 256,
                importBatchMb: 1024,
                importReadSeconds: 60,
                schemaMb: 16,
                searchFileMb: 1,
                searchResults: 500,
                compareMb: 2,
            }),
        ).resolves.toEqual({ ok: true, value: {} });
    });
});
