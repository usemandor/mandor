import { status as Status, type StatusObject } from '@grpc/grpc-js';

import type { Contract } from '../contract/contract.js';
import { fromRawHeaders } from '../metadata/from-raw-headers.js';
import type { WireRecord } from '../wire/wire-record.js';

import type { CallEnd } from './call-report.js';
import { detailsOf } from './details-of.js';
import { connectFailureOf } from './connect-failure-of.js';

/** A server may send a code the protocol does not name. */
const NAMES: Readonly<Record<number, string>> = Status;

/** Only a status that is not the server's own needs saying how it came about. */
const CAUSE: Readonly<Record<CallEnd['source'], (ending: Ending) => Partial<CallEnd>>> = {
    server: () => ({}),
    client: localCause,
};

/** Said by their own fields. */
const STATUS_HEADERS: ReadonlySet<string> = new Set(['grpc-status', 'grpc-message']);

export type Ending = {
    status: StatusObject;
    record: WireRecord;
    contract: Contract;
    proxied: boolean;
    /** The person cancelled. */
    cancelled: boolean;
    /** The time to connect ran out, in milliseconds. */
    timedOutAfter: number | undefined;
};

export function callEndOf(ending: Ending): CallEnd {
    const { status, record, contract } = ending;
    const source = sourceOf(ending);
    const code = ending.timedOutAfter === undefined ? status.code : Status.UNAVAILABLE;
    const trailers = fromRawHeaders(record.trailers, STATUS_HEADERS);

    return {
        kind: 'end',
        code,
        name: NAMES[code] ?? String(code),
        message: messageOf(ending),
        trailers,
        details: detailsOf(contract, trailers),
        source,
        ...CAUSE[source](ending),
    };
}

/** The server said it only if its own `grpc-status` is the one the call ended with. */
function sourceOf({ status, record, cancelled, timedOutAfter }: Ending): CallEnd['source'] {
    const own = cancelled || timedOutAfter !== undefined;

    return !own && record.serverStatus() === status.code ? 'server' : 'client';
}

function messageOf({ status, timedOutAfter }: Ending): string {
    if (timedOutAfter === undefined) {
        return status.details;
    }

    return `No connection within ${String(timedOutAfter)} ms`;
}

function localCause(ending: Ending): Pick<CallEnd, 'http' | 'failure'> {
    const { status, record, proxied, cancelled, timedOutAfter } = ending;
    const { httpStatus, contentType } = record;

    if (timedOutAfter !== undefined) {
        return { failure: 'connect-timeout' };
    }

    return {
        http: httpStatus === undefined ? undefined : { status: httpStatus, contentType },
        failure: cancelled
            ? undefined
            : connectFailureOf(record, status.code, status.details, proxied),
    };
}
