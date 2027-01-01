import { describe, expect, it } from 'vitest';

import { grpcStatusText } from '../../../src/report/grpc-status-text.js';
import { captured } from '../support/test-io.js';

describe('the status of a gRPC call, as a person reads it', () => {
    it.each([
        { status: 0, text: '0 OK', tone: 'green' },
        { status: 16, text: '16 UNAUTHENTICATED', tone: 'red' },
        { status: 42, text: '42 UNKNOWN', tone: 'red' },
    ])('tells $status as "$text"', ({ status, text, tone }) => {
        const out = captured();

        expect(grpcStatusText(status, out)).toBe(text);
        expect(out.tones).toEqual([[tone, text]]);
    });
});
