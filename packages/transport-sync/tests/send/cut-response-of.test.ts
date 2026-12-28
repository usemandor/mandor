import { describe, expect, it } from 'vitest';

import { cutResponseOf } from '../../src/send/cut-response-of.js';
import { SyncSendError } from '../../src/send/sync-send-error.js';
import type { SyncResponse } from '../../src/response/sync-response.js';

describe('cutResponseOf', () => {
    it('gives what a failed send carries of its response', () => {
        const error = new SyncSendError('closed');
        const response = { status: 200 } as SyncResponse;

        error.response = response;

        expect(cutResponseOf(error)).toBe(response);
    });

    it('gives nothing for a send without a head, or an error that is no send', () => {
        expect(cutResponseOf(new SyncSendError('refused'))).toBeUndefined();
        expect(cutResponseOf(new Error('other'))).toBeUndefined();
    });
});
