import { describe, expect, it } from 'vitest';

import { dynamicIp, dynamicIpv6 } from '../../src/dynamic/dynamic-network.js';

describe('made-up network addresses', () => {
    it('come from the blocks kept for documentation and are written as a URL takes them', () => {
        for (let attempt = 0; attempt < 200; attempt += 1) {
            const last = Number(dynamicIp().split('.')[3]);
            const host = new URL(`http://[${dynamicIpv6()}]/`).hostname;

            expect(dynamicIp()).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d+$/u);
            expect(last).toBeGreaterThanOrEqual(1);
            expect(last).toBeLessThanOrEqual(254);
            expect(host.startsWith('[2001:db8:')).toBe(true);
        }
    });
});
