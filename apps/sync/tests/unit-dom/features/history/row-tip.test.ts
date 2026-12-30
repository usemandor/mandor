import { describe, expect, it } from 'vitest';

import { rowTipOf } from '../../../../src/renderer/features/history/lib/row-tip.js';
import { ID_A, summaryOf } from '../../support/history-fixture.js';

describe('what the row of a send leaves to its tooltip', () => {
    it('is the host and, under it, the time and the weight of the answer', () => {
        expect(rowTipOf('api.example.com', summaryOf(ID_A), 'en')).toBe(
            'api.example.com\n120 ms · 40 B',
        );
    });

    it('is the host alone when nothing answered', () => {
        const failed = summaryOf(ID_A, { outcome: { code: 'request-timeout', kind: 'failure' } });

        expect(rowTipOf('api.example.com', failed, 'en')).toBe('api.example.com');
    });
});
