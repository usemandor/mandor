import { status as Status } from '@grpc/grpc-js';

import { fromRawHeaders } from '../metadata/from-raw-headers.js';
import type { WireRecord } from '../wire/wire-record.js';

import type { CallEnd, ConnectFailure } from './call-report.js';
import type { Ending } from './ending.js';
import { proxyWordsOf } from './proxy-words.js';
import { finalStatusOf, isPastDeadline } from './final-status.js';
import { detailsOf } from './details-of.js';
import { connectFailureOf } from './connect-failure-of.js';
import { isMiscounted } from './wire-fault.js';

/** A server may send a code the protocol does not name. */
const NAMES: Readonly<Record<number, string>> = Status;

/** Only a status that is not the server's own needs saying how it came about. */
const CAUSE: Readonly<Record<CallEnd['source'], (ending: Ending) => Partial<CallEnd>>> = {
    server: () => ({}),
    client: localCause,
};

/** What the library ends a call with when its stream or its connection goes. */
const CUTS: ReadonlySet<number> = new Set([Status.CANCELLED, Status.INTERNAL, Status.UNAVAILABLE]);

/** Said by their own fields. */
const STATUS_HEADERS: ReadonlySet<string> = new Set(['grpc-status', 'grpc-message']);

export function callEndOf(ending: Ending): CallEnd {
    const { record, contract } = ending;
    const { code, message } = finalStatusOf(ending);
    const source = sourceOf(ending, code);
    const trailers = fromRawHeaders(record.trailers, STATUS_HEADERS);

    return {
        kind: 'end',
        code,
        name: nameOf(code),
        message,
        trailers,
        details: detailsOf(contract, trailers),
        source,
        ...CAUSE[source](ending),
    };
}

/** A server can send a number no status has. */
function nameOf(code: number): string {
    return NAMES[code] ?? String(code);
}

/** An end this side makes up by itself, of a call that never reached the wire. */
export function clientEndOf(code: number, message: string, failure?: ConnectFailure): CallEnd {
    const said = { trailers: [], details: [], source: 'client' as const };

    return { kind: 'end', code, name: nameOf(code), message, ...said, ...(failure && { failure }) };
}

/**
 * The server said it only if its own `grpc-status` is the one the call ended with. A cancel that
 * came once that status was in changes nothing. Both sides keep the deadline this one set: past
 * it, whichever clock rang first, it is the time of this call that ran out.
 */
function sourceOf(ending: Ending, code: number): CallEnd['source'] {
    const { status, record, cancelled, timedOutAfter } = ending;
    const cancelledIt = cancelled && status.code === Status.CANCELLED;
    const ranOut = status.code === Status.DEADLINE_EXCEEDED && isPastDeadline(ending);
    const own = cancelledIt || ranOut || timedOutAfter !== undefined;

    return !own && record.serverStatus() === code ? 'server' : 'client';
}

function localCause(ending: Ending): Partial<CallEnd> {
    const { status, record, proxy, cancelled, timedOutAfter } = ending;

    if (timedOutAfter !== undefined) {
        return { failure: 'connect-timeout' };
    }

    const failure = cancelled
        ? undefined
        : connectFailureOf(record, status.code, status.details, proxy !== undefined);

    const http = answeredInstead(record);
    const cut = failure === undefined && http === undefined && isCut(ending);

    const miscounted = isMiscounted(ending);

    return {
        http,
        failure,
        ...(cut && { cut }),
        ...(miscounted && { miscounted }),
        ...proxyWordsOf(ending, failure),
    };
}

/** Cut, and nobody knows why: a stream reset once its time was over is the deadline at work. */
function isCut(ending: Ending): boolean {
    const { status, record, cancelled } = ending;
    const silent = record.serverStatus() === undefined;
    const ranOut = status.code === Status.CANCELLED && isPastDeadline(ending);

    return CUTS.has(status.code) && record.streamed && silent && !cancelled && !ranOut;
}

/** What answered in the place of gRPC. A gRPC answer is not one. */
function answeredInstead({ foreign, httpStatus, contentType }: WireRecord): CallEnd['http'] {
    if (!foreign || httpStatus === undefined) {
        return undefined;
    }

    return { status: httpStatus, contentType };
}
