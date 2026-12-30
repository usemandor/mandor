// The channels of what was sent (`history-channels`): how one send comes back as a request.
import { createSendableItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { historyDraftResultSchema } from '../../src/index.js';

describe('a send of the history as a request again', () => {
    it('answers an item and the files that stayed behind, and nothing else', () => {
        const item = createSendableItem({ kind: 'request', name: 'Sent' });
        const value = { item, files: ['report.pdf'] };

        expect(historyDraftResultSchema.parse({ ok: true, value })).toEqual({ ok: true, value });
        expect(() =>
            historyDraftResultSchema.parse({ ok: true, value: { ...value, secret: 'x' } }),
        ).toThrow();
    });
});
