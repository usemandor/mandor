import { describe, expect, it } from 'vitest';

import { heldSpill } from '../../src/body/held-spill.js';
import { sendFailure } from '../../src/send/send-failure.js';
import { SyncSendError } from '../../src/send/sync-send-error.js';

function held(started: boolean, headers: [string, string][] = []) {
    return {
        source: () => 'none' as const,
        wire: { started },
        spill: heldSpill({
            thresholdBytes: 1024,
            open: () => Promise.reject(new Error('nothing spills here')),
        }),
        headers,
    };
}

describe('the error a send leaves with', () => {
    it('keeps its reason once the request reached its socket, with no response to show', async () => {
        const failed = await sendFailure(new SyncSendError('closed', 'cut'), held(true));

        expect(failed.reason).toBe('closed');
        expect(failed.response).toBeUndefined();
    });

    it('names the header HTTP does not carry', async () => {
        const failed = await sendFailure(
            new SyncSendError('invalid', 'invalid x-price header'),
            held(true, [['x-price', '5 €']]),
        );

        expect(failed.message).toBe('header x-price holds "€" (U+20AC), which HTTP does not carry');
    });
});
