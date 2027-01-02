import type {
    AckDue,
    BrokerMessageFields,
    BrokerNotice,
    MessageProperties,
} from '../client/message-delivery.js';
import type { GraphqlEvent, GraphqlFrameKind } from '../graphql/graphql-protocol.js';
import type { GrpcCallFrame } from '../grpc/grpc-frame.js';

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
    /** What a gRPC connection says of one call: its kind, its call and method. */
    grpc?: GrpcCallFrame | undefined;
    /** The destination asked for by the subscription that brought the frame. */
    subscribedTo?: string | undefined;
    /** The number a broker knows a subscription by, said on the entry that grants it. */
    subscriptionId?: number | undefined;
    /** How hard the broker tries to deliver the message: 0, 1 or 2. */
    qos?: 0 | 1 | 2 | undefined;
    /** Whether the message is kept by the broker for those who come later. */
    retain?: boolean | undefined;
    /** Whether the broker says it sent this one before. */
    dup?: boolean | undefined;
    /** What travelled beside the payload; the correlation data as base64. */
    properties?: RecordedProperties | undefined;
    /** The code of the broker's answer to an emission, when it says something. */
    reasonCode?: number | undefined;
    reason?: string | undefined;
    /** Whether the broker answered that it did not take it. */
    refused?: boolean | undefined;
    /** What became of the subscription to `event`, by the broker's word. */
    subscription?: SubscriptionOutcome | undefined;
    /** Whether the subscription was asked for again by itself, on a new line. */
    resumed?: boolean | undefined;
    /** What the broker said of the connection. */
    broker?: BrokerNotice | undefined;
    /** Whether the frame left asking the broker for a receipt. */
    receipt?: boolean | undefined;
    /** What a received message of STOMP still waits to be told. */
    ackDue?: AckDue | undefined;
};
// jscpd:ignore-end

export type RecordedProperties = Omit<MessageProperties, 'correlationData'> & {
    correlationData?: string | undefined;
};

/**
 * `unknown`: the line went, or nothing answered, and nobody knows what the broker did.
 * `unconfirmed`: asked for, and the server confirms nothing, so it may or may not stand.
 */
export type SubscriptionOutcome =
    'subscribed' | 'unconfirmed' | 'refused' | 'unsubscribed' | 'unsubscribe-refused' | 'unknown';

function recordedProperties({
    correlationData,
    ...properties
}: MessageProperties): RecordedProperties {
    if (correlationData === undefined) {
        return properties;
    }

    return { ...properties, correlationData: Buffer.from(correlationData).toString('base64') };
}

/** What only STOMP says: the receipt asked for, the answer due, the subscription behind. */
function stompOf({
    ackDue,
    stomp,
    subscribedTo,
}: BrokerMessageFields): Pick<ActivityRecord, 'ackDue' | 'receipt' | 'subscribedTo'> {
    return {
        ...(subscribedTo === undefined ? {} : { subscribedTo }),
        ...(ackDue === undefined ? {} : { ackDue }),
        ...(stomp?.receipt === true ? { receipt: true } : {}),
    };
}

/** The record with what a broker said of its message; a frame of no broker stays as it was. */
export function withBroker(record: ActivityRecord, said: BrokerMessageFields): ActivityRecord {
    const { qos, retain, dup, properties, reasonCode, reason, refused } = said;

    return {
        ...record,
        ...(qos === undefined ? {} : { qos }),
        ...(retain === true ? { retain } : {}),
        ...(dup === true ? { dup } : {}),
        ...(properties === undefined ? {} : { properties: recordedProperties(properties) }),
        ...(reasonCode === undefined ? {} : { reasonCode }),
        ...(reason === undefined ? {} : { reason }),
        ...(refused === true ? { refused } : {}),
        ...stompOf(said),
    };
}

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
