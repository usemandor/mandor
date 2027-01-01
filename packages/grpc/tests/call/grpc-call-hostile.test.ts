import { describe, expect, it } from 'vitest';

import { runCall } from '../support/run-call.js';

describe('a connection that failed', () => {
    it('is told by its cause, without the noise of the library', async () => {
        const run = runCall('Unary', { url: 'grpc://127.0.0.1:1' });

        expect((await run.end).message).toBe('connect ECONNREFUSED 127.0.0.1:1');
    });
});
