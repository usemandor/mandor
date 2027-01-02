import type { ActivityRecord } from './ws-activity.js';

/** The GraphQL frames that end an operation: the server finished it or failed it. */
const ENDING: ReadonlySet<string> = new Set(['complete', 'error']);

/** The gRPC frames that end a call: the server's end, or the app giving the call up as lost. */
const ENDING_CALL: ReadonlySet<string> = new Set(['end', 'lost']);

/** The two ways the app writes that an operation ended without the server saying so. */
export type LocalEnd = 'lost' | 'interrupted';

/**
 * How the app itself ended the operation of a frame: the socket dropped before the server said
 * anything (`lost`), or after it answered and before it said it was done (`interrupted`). None
 * for a frame that crossed the wire.
 */
export function localEndOf(record: ActivityRecord): LocalEnd | undefined {
    const message = record.graphql?.message;

    return message === 'lost' || message === 'interrupted' ? message : undefined;
}

/** The operation a frame belongs to: a GraphQL operation or a gRPC call. */
export function operationIdOf(record: ActivityRecord): string | undefined {
    return record.graphql?.operationId ?? record.grpc?.callId;
}

/**
 * The operation a frame ends, if it ends one: the server completed or failed it, or the app wrote
 * that the socket dropped and gave the operation up, whether before or after an answer. That last frame goes out,
 * since the app writes it, and says nothing to the server. Main and the window read it the same
 * way: main to name the ends it leaves behind with the front of a flood, the window to take each
 * ended operation off its list.
 */
export function operationEndOf(record: ActivityRecord): string | undefined {
    const message = record.graphql?.message;
    const ends =
        localEndOf(record) !== undefined ||
        ENDING_CALL.has(record.grpc?.frame ?? '') ||
        (record.direction === 'in' && ENDING.has(message ?? ''));

    return ends ? operationIdOf(record) : undefined;
}
