import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { responseHead } from '../../src/response/response-head.js';

describe('what an answer says, in an example or in a shared response', () => {
    it('is a status, a content type and a body, with what may be told of them', () => {
        const head = z.object(responseHead);
        const answer = { status: '201', contentType: 'text/plain', body: 'made' };

        expect(head.parse({ ...answer, description: 'Made' })).toEqual({
            ...answer,
            description: 'Made',
        });
        expect(head.safeParse({ status: '201' }).success).toBe(false);
    });
});
