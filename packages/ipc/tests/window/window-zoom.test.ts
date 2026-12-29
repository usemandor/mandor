import { describe, expect, it } from 'vitest';

import {
    windowZoomedPushSchema,
    windowZoomRequestSchema,
    windowZoomResultSchema,
} from '../../src/index.js';

describe('the zoom of the window across the bridge', () => {
    it('takes a step, or nothing when the window only asks where it stands', () => {
        expect(windowZoomRequestSchema.safeParse({ step: 'in' }).success).toBe(true);
        expect(windowZoomRequestSchema.safeParse({}).success).toBe(true);
        expect(windowZoomRequestSchema.safeParse({ step: 'huge' }).success).toBe(false);
        expect(windowZoomRequestSchema.safeParse({ percent: 500 }).success).toBe(false);
    });

    it('answers and announces a percentage', () => {
        const answer = { ok: true, value: { percent: 120 } };

        expect(windowZoomResultSchema.parse(answer)).toEqual(answer);
        expect(windowZoomedPushSchema.parse({ percent: 100, reset: true }).reset).toBe(true);
        expect(windowZoomedPushSchema.safeParse({ percent: 100 }).success).toBe(false);
    });
});
