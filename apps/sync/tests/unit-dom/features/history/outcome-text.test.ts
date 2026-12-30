import { describe, expect, it } from 'vitest';

import { outcomeText } from '../../../../src/renderer/features/history/lib/outcome-text.js';
import { summaryOf, ID_A } from '../../support/history-fixture.js';

describe('how a send ended, in one word of the row', () => {
    it('is the status of the answer, or the word given for a failure', () => {
        const failure = { code: 'request-timeout', kind: 'failure' } as const;

        expect(outcomeText(summaryOf(ID_A), 'Error')).toBe('200');
        expect(outcomeText(summaryOf(ID_A, { outcome: failure }), 'Error')).toBe('Error');
    });
});
