import { WS_FAILURE_CODE, type WsFailureReason } from '@mandor/ipc';

import type { ConnectionFault, NewActivityEntry } from '../../../activity/activity-entry.js';
import { graphqlCloseFault, type GraphqlClosure } from './graphql-close-reasons.js';

/**
 * What explains a retry: a GraphQL close the server sent with a code says so first, as the code
 * is the server's own answer. Without one, the failure of the attempt, or, with no reason either,
 * that a live socket dropped; a code the table does not know only adds its words to that.
 */
function faultOf(
    reason: WsFailureReason | undefined,
    closure: GraphqlClosure | undefined,
): Pick<ConnectionFault, 'code' | 'message'> {
    const closed = closure === undefined ? undefined : graphqlCloseFault(closure);

    if (closed?.known === true || (closed !== undefined && reason === undefined)) {
        return { code: closed.code, message: closed.message };
    }

    return { code: reason === undefined ? 'ws-connection-lost' : WS_FAILURE_CODE[reason] };
}

/** The line of the timeline that says a fault, at the moment it happened. */
export function connectionFaultOf(fault: ConnectionFault): NewActivityEntry {
    return { at: fault.at, bytes: 0, detail: fault, kind: 'connection-fault' };
}

/**
 * The entry a retry push writes on the timeline: why the attempt before it could not open, or,
 * with no reason, that a live socket dropped. A GraphQL connection brings how its socket closed,
 * and `answer` is what the server said of that attempt.
 */
export function connectionFaultEntry(
    reason: WsFailureReason | undefined,
    at: number = Date.now(),
    closure?: GraphqlClosure,
    answer?: string,
): NewActivityEntry {
    const fault: ConnectionFault = { at, ...faultOf(reason, closure), answer };

    return connectionFaultOf(fault);
}
