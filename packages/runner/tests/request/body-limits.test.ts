import { describe, expect, it } from 'vitest';

import { BODY_WINDOW_BYTES } from '@mandor/ipc';

import { SPILL_BYTES } from '../../src/request/body-limits.js';

describe('the limits of a response body in main', () => {
    it('spills a body in whole windows, so the first read never cuts a smaller one short', () => {
        expect(SPILL_BYTES % BODY_WINDOW_BYTES).toBe(0);
        expect(SPILL_BYTES).toBeGreaterThan(BODY_WINDOW_BYTES);
    });
});
