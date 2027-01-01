import { describe, expect, it } from 'vitest';

import { sizingOf } from '../../src/manager/connection-manager-options.js';

describe('how the activity of a connection is batched', () => {
    it('fills in what nobody chose', () => {
        expect(sizingOf({ batchSize: 2 })).toEqual({
            batchSize: 2,
            batchWindowMs: 50,
            bufferMax: 1_000,
        });
    });
});
