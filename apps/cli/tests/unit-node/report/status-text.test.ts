import { describe, expect, it } from 'vitest';

import { statusText } from '../../../src/report/status-text.js';
import { captured } from '../support/test-io.js';

describe('the status of an answer, as a person reads it', () => {
    it.each([
        { status: 101, text: '101 Switching Protocols', tone: 'dim' },
        { status: 201, text: '201 Created', tone: 'green' },
        { status: 304, text: '304 Not Modified', tone: 'cyan' },
        { status: 404, text: '404 Not Found', tone: 'yellow' },
        { status: 503, text: '503 Service Unavailable', tone: 'red' },
        { status: 599, text: '599', tone: 'red' },
    ])('tells $status as "$text", toned by its class', ({ status, text, tone }) => {
        const out = captured();

        expect(statusText(status, out)).toBe(text);
        expect(out.tones).toEqual([[tone, text]]);
    });

    it('is a dim dash when no answer came', () => {
        const out = captured();

        expect(statusText(null, out)).toBe('—');
        expect(out.tones).toEqual([['dim', '—']]);
    });

    it('reads a gRPC status by its own name, not as one of HTTP', () => {
        const out = captured();

        expect(statusText(0, out, 'GRPC')).toBe('0 OK');
        expect(statusText(5, out, 'GRPC')).toBe('5 NOT_FOUND');
        expect(statusText(99, out, 'GRPC')).toBe('99 UNKNOWN');
    });
});
