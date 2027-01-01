import { describe, expect, it } from 'vitest';

import { lineLostMessage } from '../../src/client/line-lost-message.js';

describe('why nobody knows of a request', () => {
    it('is the line, and the words of the server when it said any', () => {
        expect(lineLostMessage(undefined)).toBe('the line went before the answer');
        expect(lineLostMessage('')).toBe('the line went before the answer');
        expect(lineLostMessage('not_found')).toBe(
            'the line went before the answer, after the server said: not_found',
        );
    });
});
