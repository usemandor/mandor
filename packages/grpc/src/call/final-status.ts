import { status as Status } from '@grpc/grpc-js';

import type { Ending } from './ending.js';

/** What `grpc-timeout`, rounded, and two clocks can be apart. */
const DEADLINE_SLACK_MS = 20;

type FinalStatus = { code: number; message: string };

/**
 * The status to tell. The library writes "cancelled" for a stream the server reset, which nobody
 * here asked for: once the deadline passed that is the deadline, as grpc-go reads it.
 */
export function finalStatusOf(ending: Ending): FinalStatus {
    const { status, timedOutAfter } = ending;

    if (timedOutAfter !== undefined) {
        const message = `No connection within ${String(timedOutAfter)} ms`;

        return { code: Status.UNAVAILABLE, message };
    }

    if (!isCutOff(ending)) {
        return { code: status.code, message: status.details };
    }

    if (isPastDeadline(ending)) {
        const message = 'The deadline passed and the server cut the call off';

        return { code: Status.DEADLINE_EXCEEDED, message };
    }

    return {
        code: Status.CANCELLED,
        message: 'The server cut the call off without giving a status',
    };
}

function isCutOff({ status, record, cancelled }: Ending): boolean {
    return status.code === Status.CANCELLED && !cancelled && record.serverStatus() === undefined;
}

function isPastDeadline({ deadline, endedAt }: Ending): boolean {
    return deadline !== undefined && endedAt >= deadline - DEADLINE_SLACK_MS;
}
