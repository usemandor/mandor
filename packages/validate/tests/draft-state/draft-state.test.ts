import { describe, expect, it } from 'vitest';

import { isBlankDraft } from '../../src/draft-state/draft-state.js';

describe('whether a draft says anything (isBlankDraft)', () => {
    it('takes an empty text and one of only spaces and lines as blank', () => {
        expect(isBlankDraft('')).toBe(true);
        expect(isBlankDraft('  \n\t ')).toBe(true);
    });

    it('takes any other character as something written', () => {
        expect(isBlankDraft('  {')).toBe(false);
    });
});
