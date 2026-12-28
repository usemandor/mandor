import { describe, expect, it } from 'vitest';

import { answeredOf } from '../../../../../src/renderer/features/requests/lib/answered.js';
import { httpResponseWith } from '../../../../unit-dom/support/http-response.js';

describe('the entry that brought a response (answeredOf)', () => {
    it('is a send that is done, or one that failed with part of the answer', () => {
        const response = httpResponseWith();

        expect(answeredOf({ response, state: 'done' })?.response).toBe(response);
        expect(answeredOf({ error: 'request-closed', response, state: 'failed' })?.response).toBe(
            response,
        );
    });

    it('is nothing before an answer, or after a failure with none', () => {
        expect(answeredOf({ state: 'idle' })).toBeUndefined();
        expect(answeredOf({ sendId: 's', state: 'sending' })).toBeUndefined();
        expect(answeredOf({ error: 'request-unreachable', state: 'failed' })).toBeUndefined();
    });
});
