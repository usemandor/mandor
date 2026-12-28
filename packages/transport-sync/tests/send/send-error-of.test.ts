import { describe, expect, it } from 'vitest';

import { sendErrorOf } from '../../src/send/send-error-of.js';

describe('the error a send leaves with', () => {
    it('says what the code means before what Node said', () => {
        const raised = Object.assign(new Error('no protocols available'), {
            code: 'ERR_SSL_NO_PROTOCOLS_AVAILABLE',
        });

        expect(sendErrorOf(raised, 'none')).toMatchObject({
            reason: 'tls-versions',
            message: 'the lowest TLS version allowed is above the highest: no protocols available',
        });
    });
});
