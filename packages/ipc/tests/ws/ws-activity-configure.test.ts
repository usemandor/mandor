import { describe, expect, it } from 'vitest';

import { wsActivityConfigureRequestSchema } from '../../src/index.js';

describe('the request of ws:activity-configure', () => {
    it('takes a weight up to the largest the settings offer', () => {
        expect(wsActivityConfigureRequestSchema.parse({ maxMb: 50 })).toEqual({ maxMb: 50 });
        expect(wsActivityConfigureRequestSchema.safeParse({ maxMb: 51 }).success).toBe(false);
        expect(wsActivityConfigureRequestSchema.safeParse({ maxMb: 0 }).success).toBe(false);
        expect(wsActivityConfigureRequestSchema.safeParse({ maxMb: 2, x: 1 }).success).toBe(false);
    });
});
