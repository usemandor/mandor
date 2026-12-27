import { describe, expect, it } from 'vitest';

import { identifiedRun } from '../../../src/run/identified-run.js';

describe('a run named by the ids a command takes', () => {
    it('puts the workspace before the path of each step and unreadable file', () => {
        const run = {
            steps: [{ id: 'payments/orders/list', name: 'list' }],
            unreadable: [{ id: 'payments/broken', name: 'broken' }],
            passed: false,
        };

        expect(identifiedRun(run, 'shop')).toEqual({
            steps: [{ id: 'shop/payments/orders/list', name: 'list' }],
            unreadable: [{ id: 'shop/payments/broken', name: 'broken' }],
            passed: false,
        });
    });
});
