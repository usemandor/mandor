import { status as Status } from '@grpc/grpc-js';

import { whyNotOpened } from '../wire/inflate-frame.js';

import type { Ending, FinalStatus } from './ending.js';

type Rule = (ending: Ending) => FinalStatus | undefined;

/** First match wins: what the server did say goes before what can be made of the rest. */
const RULES: readonly Rule[] = [
    unreadableStatus,
    notGrpc,
    unopened,
    unknownFlag,
    cutShort,
    wrongCount,
];

/**
 * What arrived and is not gRPC. The library ends such a call with no code, with a code that is not
 * a number, with that of a limit nobody reached, or with an OK.
 */
export function wireFaultOf(ending: Ending): FinalStatus | undefined {
    // A call the person let go is theirs, whatever was left half way.
    if (ending.cancelled && ending.status.code === Status.CANCELLED) {
        return undefined;
    }

    return RULES.map((rule) => rule(ending)).find((fault) => fault !== undefined);
}

function unreadableStatus({ status, record }: Ending): FinalStatus | undefined {
    const text = record.statusText();

    if (text === undefined || !Number.isNaN(record.serverStatus())) {
        return undefined;
    }

    const said = status.details === '' ? '' : ` (${status.details})`;
    const message = `The server sent a grpc-status that is not a number: "${text}"${said}`;

    return { code: Status.UNKNOWN, message };
}

/** Only for a 200: the library already reads the other HTTP statuses as gRPC says to. */
function notGrpc({ status, record }: Ending): FinalStatus | undefined {
    const { httpStatus, contentType } = record;

    const answered = httpStatus === 200 && record.foreign && record.serverStatus() === undefined;

    if (!answered || status.code === Status.DEADLINE_EXCEEDED) {
        return undefined;
    }

    const type = contentType === undefined ? 'no content-type' : `content-type "${contentType}"`;

    return { code: Status.UNKNOWN, message: `What answered is not gRPC: HTTP 200 with ${type}` };
}

/** A message the library cannot open ends the call with no code at all. */
function unopened({ status, record }: Ending): FinalStatus | undefined {
    if (Number.isInteger(status.code)) {
        return undefined;
    }

    const message = `A message could not be opened: ${whyNotOpened(record.encoding)}`;

    return { code: Status.INTERNAL, message };
}

/** The library takes any flag but 1 for a message sent as it is. */
function unknownFlag({ status, record }: Ending): FinalStatus | undefined {
    const flag = record.frames.unknownFlag;

    if (status.code !== Status.OK || flag === undefined) {
        return undefined;
    }

    const message = `A message is marked with compression flag ${String(flag)}, which gRPC does not have`;

    return { code: Status.INTERNAL, message };
}

/** An OK over half a message would lose it without a word. */
function cutShort({ status, record }: Ending): FinalStatus | undefined {
    if (status.code !== Status.OK || record.frames.unfinished() === undefined) {
        return undefined;
    }

    return { code: Status.INTERNAL, message: 'The response ended in the middle of a message' };
}

/**
 * The server said OK and did not bring the one message of the method: none, or several. A message
 * cut in half is told as that.
 */
export function isMiscounted({ status, record, answersOnce }: Ending): boolean {
    const saidOk = status.code === Status.OK && record.serverStatus() === Status.OK;

    return (
        answersOnce &&
        saidOk &&
        record.frames.arrived !== 1 &&
        record.frames.unfinished() === undefined
    );
}

function wrongCount(ending: Ending): FinalStatus | undefined {
    if (!isMiscounted(ending)) {
        return undefined;
    }

    const { arrived } = ending.record.frames;
    const count = arrived === 0 ? 'no message' : `${String(arrived)} messages`;
    const message = `The server answered OK with ${count}; this method answers with exactly one`;

    return { code: Status.UNIMPLEMENTED, message };
}
