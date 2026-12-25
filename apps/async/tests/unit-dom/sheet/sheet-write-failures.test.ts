import { settlePendingWrites } from '@mandor/shell';
import { describe, expect, it } from 'vitest';

import {
    noteFailedWrite,
    settleSheetWrite,
} from '../../../src/renderer/sheet/lib/sheet-write-failures.js';

const RESOURCE = 'mandor://local/events/item/pedido-creado';

describe('settleSheetWrite', () => {
    it('lets a sheet go once what it waited to write reached the file', async () => {
        noteFailedWrite(RESOURCE);

        // A refusal told before this one was already shown: it keeps nothing.
        await expect(settleSheetWrite(RESOURCE)).resolves.toBe(true);
        await expect(settlePendingWrites()).resolves.toBeUndefined();
    });
});
