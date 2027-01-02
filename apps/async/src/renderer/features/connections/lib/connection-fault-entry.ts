import { wsFailureCode, type WsFailureReason } from '@mandor/ipc';
import type { ConnectionTransport } from '@mandor/schema';

import type { ConnectionFault, NewActivityEntry } from '../../../activity/activity-entry.js';
import { graphqlCloseFault, type GraphqlClosure } from './graphql-close-reasons.js';

/** What is known of one retry of a socket. */
type Retry = {
    reason: WsFailureReason | undefined;
    at?: number;
    /** How a GraphQL socket closed, which explains itself by the code. */
    closure?: GraphqlClosure | undefined;
    /** What the server said of the attempt. */
    answer?: string | undefined;
    transport?: ConnectionTransport | undefined;
};

/**
 * What explains a retry: a GraphQL close the server sent with a code says so first, as the code
 * is the server's own answer. Without one, the failure of the attempt, or, with no reason either,
 * that a live socket dropped; a code the table does not know only adds its words to that.
 */
function faultOf({ reason, closure, transport }: Retry): Pick<ConnectionFault, 'code' | 'message'> {
    const closed = closure === undefined ? undefined : graphqlCloseFault(closure);

    if (closed?.known === true || (closed !== undefined && reason === undefined)) {
        return { code: closed.code, message: closed.message };
    }

    return {
        code: reason === undefined ? 'ws-connection-lost' : wsFailureCode(reason, transport),
    };
}

/** The line of the timeline that says a fault, at the moment it happened. */
export function connectionFaultOf(fault: ConnectionFault): NewActivityEntry {
    return { at: fault.at, bytes: 0, detail: fault, kind: 'connection-fault' };
}

/**
 * The entry a retry push writes on the timeline: why the attempt before it could not open, or,
 * with no reason, that a live socket dropped.
 */
export function connectionFaultEntry(retry: Retry): NewActivityEntry {
    const { at = Date.now(), answer } = retry;
    const fault: ConnectionFault = { at, ...faultOf(retry), answer };

    return connectionFaultOf(fault);
}
