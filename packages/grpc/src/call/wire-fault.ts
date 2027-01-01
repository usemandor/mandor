import { status as Status } from '@grpc/grpc-js';

import { whyNotOpened } from '../wire/inflate-frame.js';

import type { Ending, FinalStatus } from './ending.js';

type Rule = (ending: Ending) => FinalStatus | undefined;

/** First match wins: what the server did say goes before what can be made of the rest. */
const RULES: readonly Rule[] = [unreadableStatus, unopened];

/**
 * What arrived and is not gRPC. The library ends such a call with no code, or with a code that is
 * not a number.
 */
export function wireFaultOf(ending: Ending): FinalStatus | undefined {
    // A call the person let go is theirs, whatever was left half way.
    if (ending.cancelled && ending.status.code === Status.CANCELLED) {
        return undefined;
    }

    return RULES.map((rule) => rule(ending)).find((fault) => fault !== undefined);
}

function unreadableStatus({ status, record }: Ending): FinalStatus | undefined {
    if (!Number.isNaN(record.serverStatus())) {
        return undefined;
    }

    const quoted = `"${record.statusText() ?? ''}"`;
    const said = status.details === '' ? '' : ` (${status.details})`;
    const message = `The server sent a grpc-status that is not a number: ${quoted}${said}`;

    return { code: Status.UNKNOWN, message };
}

/** A message the library cannot open ends the call with no code at all. */
function unopened({ status, record }: Ending): FinalStatus | undefined {
    if (Number.isInteger(status.code)) {
        return undefined;
    }

    const message = `A message could not be opened: ${whyNotOpened(record.encoding)}`;

    return { code: Status.INTERNAL, message };
}
