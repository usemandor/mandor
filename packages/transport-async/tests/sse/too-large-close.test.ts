import { describe, expect, it } from 'vitest';

import { isFarewell, isFatalClosure } from '../../src/manager/fatal-closure.js';
import { TOO_LARGE_CLOSE } from '../../src/sse/too-large-close.js';

describe('the close of an event past the limit (TOO_LARGE_CLOSE)', () => {
    it('borrows the code WebSocket has for a message too big', () => {
        expect(TOO_LARGE_CLOSE).toBe(1009);
    });

    it('ends the tries of an event stream, which would meet the same event again', () => {
        const closure = { code: TOO_LARGE_CLOSE, reason: '' };

        expect(isFatalClosure('sse', closure)).toBe(true);
        expect(isFarewell('sse', closure)).toBe(false);
    });
});
