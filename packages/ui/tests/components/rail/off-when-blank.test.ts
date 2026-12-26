import { describe, expect, it } from 'vitest';

import { offWhenBlank } from '../../../src/components/rail/off-when-blank.js';

describe('why an action over a text is off (offWhenBlank)', () => {
    it('gives the reason while nothing is written, and none once there is', () => {
        expect(offWhenBlank(' \n', 'Nothing is written')).toBe('Nothing is written');
        expect(offWhenBlank('{}', 'Nothing is written')).toBeUndefined();
    });
});
