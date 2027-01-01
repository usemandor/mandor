import { Metadata, status as Status } from '@grpc/grpc-js';
import { describe, expect, it } from 'vitest';

import type { Ending } from '../../src/call/ending.js';
import { wireFaultOf } from '../../src/call/wire-fault.js';
import { WireRecord } from '../../src/wire/wire-record.js';
import { ECHO } from '../support/echo-contract.js';

type Given = { code: number; cancelled?: boolean; trailers?: string[] };

/** A call over, as the library and the wire left it. */
function endingOf({ code, cancelled = false, trailers = [] }: Given): Ending {
    const record = new WireRecord(100);
    const status = { code: Status.OK, details: '', metadata: new Metadata() };

    record.trailers = trailers;
    // The library ends some calls with a code outside its own type.
    Reflect.set(status, 'code', code);

    return {
        status,
        record,
        contract: ECHO,
        proxied: false,
        cancelled,
        timedOutAfter: undefined,
        deadline: undefined,
        endedAt: 0,
    };
}

describe('wireFaultOf', () => {
    it('gives a code to a call the library ended with none', () => {
        expect(wireFaultOf(endingOf({ code: Number.NaN }))).toMatchObject({ code: 13 });
    });

    it('leaves a call the person cancelled as theirs', () => {
        const trailers = ['grpc-status', 'abc'];

        expect(wireFaultOf(endingOf({ code: 1, cancelled: true, trailers }))).toBeUndefined();
    });
});
