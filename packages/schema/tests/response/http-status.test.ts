import { describe, expect, it } from 'vitest';

import { httpStatusSchema } from '../../src/response/http-status.js';

describe('the status of a response', () => {
    /** A server may answer past the five hundreds, and its answer is still an answer. */
    it('is any number of three digits', () => {
        expect([100, 599, 600, 999].map((status) => httpStatusSchema.parse(status))).toEqual([
            100, 599, 600, 999,
        ]);
    });

    it('is the code of a gRPC answer below a hundred', () => {
        expect([0, 5, 16].map((status) => httpStatusSchema.parse(status))).toEqual([0, 5, 16]);
    });

    it('is nothing else', () => {
        expect(
            [-1, 1_000, 200.5].map((status) => httpStatusSchema.safeParse(status).success),
        ).toEqual([false, false, false]);
    });
});
