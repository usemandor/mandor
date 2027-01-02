import { LONGEST_TIMER_MS } from '../network/longest-timer.js';
import type { WireRecord } from '../wire/wire-record.js';

/** Unset, or zero as settings write "no limit". */
export function deadlineOf(deadlineMs: number | undefined): number | undefined {
    const limited = deadlineMs !== undefined && deadlineMs > 0;

    return limited ? Date.now() + deadlineMs : undefined;
}

/** The first of the moments that are set, in epoch milliseconds; infinite when none is. */
export function earliestOf(...moments: readonly (number | undefined)[]): number {
    return Math.min(...moments.map((moment) => moment ?? Number.POSITIVE_INFINITY));
}

/** Runs `passed` when the deadline comes, for a call that has one. */
export function atDeadline(
    deadline: number | undefined,
    passed: () => void,
): NodeJS.Timeout | undefined {
    if (deadline === undefined) {
        return undefined;
    }

    return setTimeout(passed, Math.min(deadline - Date.now(), LONGEST_TIMER_MS));
}

/** Runs `expired` unless the stream of the call gets a connection in time. Zero waits for ever. */
export function awaitConnection(
    record: WireRecord,
    timeoutMs: number,
    expired: () => void,
): NodeJS.Timeout | undefined {
    if (timeoutMs <= 0) {
        return undefined;
    }

    const timer = setTimeout(expired, Math.min(timeoutMs, LONGEST_TIMER_MS));

    record.whenStreaming(() => {
        clearTimeout(timer);
    });

    return timer;
}
