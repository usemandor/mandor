import { Metadata, status as Status } from '@grpc/grpc-js';
import { describe, expect, it } from 'vitest';

import type { Ending } from '../../src/call/ending.js';
import { wireFaultOf } from '../../src/call/wire-fault.js';
import { WireRecord } from '../../src/wire/wire-record.js';
import { ECHO } from '../support/echo-contract.js';

type Given = { code: number; cancelled?: boolean; trailers?: string[] };

/** A call over, with the first byte of a message of four left on the wire. */
function endingOf({ code, cancelled = false, trailers = [] }: Given): Ending {
    const record = new WireRecord(100);
    const status = { code: Status.OK, details: '', metadata: new Metadata() };

    record.frames.write(Buffer.from([0, 0, 0, 0, 4, 1]));
    record.trailers = trailers;
    // The library ends some calls with a code outside its own type.
    Reflect.set(status, 'code', code);

    return {
        status,
        record,
        contract: ECHO,
        answersOnce: false,
        proxy: undefined,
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

    it('still tells a message cut in half when the cancel came after the OK', () => {
        expect(wireFaultOf(endingOf({ code: 0, cancelled: true }))).toMatchObject({ code: 13 });
    });

    it('says nothing of half a message under an error of the server', () => {
        expect(wireFaultOf(endingOf({ code: 8 }))).toBeUndefined();
    });
});
