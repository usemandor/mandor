import { status as Status } from '@grpc/grpc-js';

import { connectionWords } from './connection-words.js';
import type { Ending, FinalStatus } from './ending.js';
import { wireFaultOf } from './wire-fault.js';

/** What `grpc-timeout`, rounded, and two clocks can be apart. */
const DEADLINE_SLACK_MS = 20;

/**
 * The status to tell. The library writes "cancelled" for a stream the server reset, which nobody
 * here asked for: once the deadline passed that is the deadline, as grpc-go reads it.
 */
export function finalStatusOf(ending: Ending): FinalStatus {
    const { timedOutAfter } = ending;

    if (timedOutAfter !== undefined) {
        const message = `No connection within ${String(timedOutAfter)} ms`;

        return { code: Status.UNAVAILABLE, message };
    }

    return wireFaultOf(ending) ?? libraryStatusOf(ending);
}

function libraryStatusOf(ending: Ending): FinalStatus {
    const { status, record } = ending;

    if (!isCutOff(ending)) {
        // A server may say anything; only what the library wrote is put in other words.
        const own = record.serverStatus() === undefined;
        const message = own ? connectionWords(status.details) : status.details;

        return { code: status.code, message };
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

export function isPastDeadline({ deadline, endedAt }: Ending): boolean {
    return deadline !== undefined && endedAt >= deadline - DEADLINE_SLACK_MS;
}
