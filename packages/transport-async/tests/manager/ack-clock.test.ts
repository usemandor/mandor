import { afterEach, describe, expect, it, vi } from 'vitest';

import { recordReply, settleAck } from '../../src/manager/ack-waiting.js';
import { ackBookOf, armedAck } from '../support/ack-book.js';

const EMISSION = { connectionId: 'gateway', data: 'hola', expectAck: { timeoutMs: 1_000 } };
const ONE_HOUR_MS = 3_600_000;

function setTheClockBack(): void {
    vi.setSystemTime(Date.now() - ONE_HOUR_MS);
}

/**
 * A machine sets its clock while a connection is open. The time of an answer is a stretch, not
 * two readings of that clock: a negative one is refused at the bridge, and takes its batch.
 */
describe('the time of an answer when the clock of the machine is set back', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('is the time that went by', () => {
        vi.useFakeTimers();
        const { connection } = ackBookOf();

        armedAck(connection, EMISSION);
        setTheClockBack();
        vi.advanceTimersByTime(20);

        expect(settleAck(connection, 'ack-gateway-1')).toBe(20);
    });

    it('is the time that went by for a wait that ran out, and for the answer after it', () => {
        vi.useFakeTimers();
        const { connection, recorded } = ackBookOf();

        armedAck(connection, EMISSION);
        setTheClockBack();
        vi.advanceTimersByTime(1_500);

        const late = recordReply(connection, { data: 'hola', replyTo: 'ack-gateway-1' });

        expect(recorded).toMatchObject([{ elapsedMs: 1_000, timedOut: true }]);
        expect(late).toMatchObject({ elapsedMs: 1_500, lateReply: true });
    });

    /** The bridge takes whole milliseconds. */
    it('is a whole number of milliseconds', () => {
        const { connection } = ackBookOf();
        const clock = vi.spyOn(performance, 'now').mockReturnValue(1_000.2);

        armedAck(connection, EMISSION);
        clock.mockReturnValue(1_010.9);

        expect(settleAck(connection, 'ack-gateway-1')).toBe(11);
        clock.mockRestore();
    });
});
