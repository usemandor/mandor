import { describe, expect, it } from 'vitest';

import { takeKeys } from '../../src/lib/take-keys.js';

describe('the words of the button that takes a side (take-keys)', () => {
    it('deletes for a side that deleted, keeps a whole file, and names the rest', () => {
        expect(takeKeys('theirs', 'deleted', true, false)[0]).toBe('deleteIt');
        expect(takeKeys('ours', 'edited', true, false)[0]).toBe('keepIt');
        expect(takeKeys('ours', 'edited', false, false)[0]).toBe('useMine');
        expect(takeKeys('theirs', 'edited', false, false)[0]).toBe('useTheirs');
        expect(takeKeys('theirs', 'edited', false, true)[0]).toBe('useTheirsUnnamed');
    });
});
