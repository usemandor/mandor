import { Metadata, status as Status } from '@grpc/grpc-js';
import { describe, expect, it } from 'vitest';

import type { Ending } from '../../src/call/ending.js';
import { finalStatusOf } from '../../src/call/final-status.js';
import { WireRecord } from '../../src/wire/wire-record.js';
import { ECHO } from '../support/echo-contract.js';

/** A call that ended cancelled, well after its deadline, with the trailers given. */
function late(trailers: string[], cancelled = false): Ending {
    const status = { code: Status.CANCELLED, details: 'as given', metadata: new Metadata() };

    return {
        status,
        record: Object.assign(new WireRecord(100), { trailers }),
        contract: ECHO,
        answersOnce: false,
        proxy: undefined,
        cancelled,
        timedOutAfter: undefined,
        deadline: 0,
        endedAt: 1_000,
    };
}

describe('finalStatusOf', () => {
    it.each([
        ['the server said it was cancelled', late(['grpc-status', '1'])],
        ['the person cancelled', late([], true)],
    ])('does not call it a deadline when %s', (_name, ending) => {
        expect(finalStatusOf(ending)).toEqual({ code: 1, message: 'as given' });
    });
});
