import type { GraphqlEvent, GraphqlFrameKind } from '../graphql/graphql-protocol.js';

// This type mirrors the contract on purpose: the package may not import it.
// jscpd:ignore-start
/**
 * One frame seen on a connection, inbound or outbound. Mirrors the `ActivityRecord` of
 * `@mandor/ipc` field for field, so a batch crosses the bridge without mapping — but this
 * package does not import the contract: traffic stays traffic.
 */
export type ActivityRecord = {
    direction: 'in' | 'out';
    /** The text of the frame, or the base64 of its bytes when `binary` says so. */
    data: string;
    /** Whether `data` carries bytes: a frame that is not UTF-8 dies on the way to a string. */
    binary?: boolean | undefined;
    /** Epoch milliseconds, for the timeline. */
    at: number;
    /** What the frame was sent from, when the caller named it. Nothing arrives with one. */
    origin?: string | undefined;
    /** The named event that carried the frame; the transports without names say nothing. */
    event?: string | undefined;
    /** The identifier of this emission, when the caller asked to hear back about it. */
    id?: string | undefined;
    /** The identifier of the emission this frame answers. */
    replyTo?: string | undefined;
    /** The id the server gave a server-sent event. */
    eventId?: string | undefined;
    /** Whether this frame is the close of a wait that ran out of time. */
    timedOut?: boolean | undefined;
    /** Whether the frame left without meeting the schema its item promised. */
    schemaUnmet?: boolean | undefined;
    /** Whether nothing could check the frame that left against its schema. */
    schemaUnchecked?: boolean | undefined;
    /** How long the answer took, measured from the emission it answers. */
    elapsedMs?: number | undefined;
    /**
     * How many arguments the event carried, when it was not exactly one: none, or several. A
     * frame with one says nothing here.
     */
    args?: number | undefined;
    /** The one argument was a string that also reads as a number, a boolean or a null. */
    asString?: boolean | undefined;
    /** Whether this answer came after the wait for it had run out. */
    lateReply?: boolean | undefined;
    /** Whether this closes a wait whose connection dropped: nobody knows what the server did. */
    lost?: boolean | undefined;
    /** The number of a frame this side sent: what is learned of it later comes under it. */
    sendId?: number | undefined;
    /** Whether the frame of that number never left: its line went first. */
    unsent?: boolean | undefined;
    /** What a GraphQL socket made of the frame: its kind, and the operation it belongs to. */
    graphql?: { message: GraphqlFrameKind; operationId?: string | undefined } | undefined;
};
// jscpd:ignore-end

/**
 * The record of one frame seen now, with the name of what carried it when there is one. Bytes
 * are encoded here and nowhere else: the record is what leaves this package, and a frame that
 * never was text has to reach the window whole.
 */
export function recordOf(
    direction: 'in' | 'out',
    data: string | Uint8Array,
    origin: string | undefined,
    event: string | undefined,
): ActivityRecord {
    const seen = { at: Date.now(), direction, event, origin };

    if (typeof data === 'string') {
        return { ...seen, data };
    }

    // A view over the bytes where they lie: `Buffer.from(bytes)` copied every frame once more.
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);

    return { ...seen, binary: true, data: bytes.toString('base64') };
}

/**
 * The record with how many arguments its event carried, when that was not exactly one: a frame
 * with one says nothing, as it always did.
 */
export function withArgs(record: ActivityRecord, args: number | undefined): ActivityRecord {
    if (args === undefined) {
        return record;
    }

    return { ...record, args };
}

/** The record with the id of its server-sent event, when the server gave it one. */
export function withEventId(record: ActivityRecord, eventId: string | undefined): ActivityRecord {
    return eventId === undefined ? record : { ...record, eventId };
}

/** The record with what a GraphQL socket made of its frame; a frame it did not read stays as it was. */
export function withGraphql(
    record: ActivityRecord,
    event: GraphqlEvent | undefined,
): ActivityRecord {
    if (event === undefined) {
        return record;
    }

    return {
        ...record,
        graphql: {
            message: event.kind,
            ...(event.operationId === undefined ? {} : { operationId: event.operationId }),
        },
    };
}
