import { describe, expect, it } from 'vitest';

import { SWIPE_OF_POSITION } from '../../src/lib/toast-position.js';

describe('the corner of the notices', () => {
    it('swipes a notice away toward the side its corner stands on', () => {
        expect(SWIPE_OF_POSITION).toEqual({
            'bottom-left': 'left',
            'bottom-right': 'right',
            'top-left': 'left',
            'top-right': 'right',
        });
    });
});
