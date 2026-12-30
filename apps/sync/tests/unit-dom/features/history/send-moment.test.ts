import { describe, expect, it } from 'vitest';

import { sendMomentOf } from '../../../../src/renderer/features/history/lib/send-moment.js';

const NOW = new Date(2026, 8, 10, 12, 0);

describe('when a send left', () => {
    it('names today and yesterday, and any other day by its date', () => {
        const keyOf = (day: number) =>
            sendMomentOf(new Date(2026, 8, day, 9, 5).toISOString(), NOW, 'en').key;

        expect(keyOf(10)).toBe('sentToday');
        expect(keyOf(9)).toBe('sentYesterday');
        expect(keyOf(2)).toBe('sentOn');
    });

    it('says the hour with it', () => {
        const moment = sendMomentOf(new Date(2026, 8, 10, 9, 5).toISOString(), NOW, 'en');

        expect(moment.time).toBe('09:05 AM');
    });
});
