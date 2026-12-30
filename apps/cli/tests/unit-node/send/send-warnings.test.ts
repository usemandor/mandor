import { describe, expect, it } from 'vitest';

import { sendWarnings } from '../../../src/send/send-warnings.js';

describe('what a send says beside its answer', () => {
    it('names what of the curl is not followed and what went as written', () => {
        const step = {
            logs: [],
            undefinedVariables: ['id'],
            withheldCauses: { token: 'no-value' as const },
        };
        const told = sendWarnings(step, [{ code: 'unknownOption', subject: '--bogus' }]);

        expect(told).toEqual([
            expect.stringContaining('--bogus'),
            'Nothing defines {{id}}: left as written.',
            '`token` has no value here: set MANDOR_VAR_TOKEN.',
        ]);
    });

    it('says nothing of a send with nothing to say', () => {
        expect(sendWarnings({ logs: [] }, [])).toEqual([]);
    });
});
