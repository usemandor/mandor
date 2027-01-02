import type { CollectionNode } from '../collection/collection-node.js';
import { eventOfMessage } from './event-of-message.js';
import { eventNameOf } from './inbound-frame.js';
import { MESSAGE_ITEM_KIND } from './message-item-kind.js';
import { MQTT_MESSAGE_ITEM_KIND } from './mqtt-message-item-kind.js';
import { SOCKETIO_MESSAGE_ITEM_KIND } from './socketio-message-item-kind.js';
import { STOMP_MESSAGE_ITEM_KIND } from './stomp-message-item-kind.js';

/** The kinds of message a frame that came in can be judged by. */
export type InboundKind =
    | typeof MESSAGE_ITEM_KIND
    | typeof MQTT_MESSAGE_ITEM_KIND
    | typeof SOCKETIO_MESSAGE_ITEM_KIND
    | typeof STOMP_MESSAGE_ITEM_KIND;

type Addressed = {
    name: string;
    channel?: string | undefined;
    event?: string | undefined;
    topic?: string | undefined;
    destination?: string | undefined;
};

/** What a saved message of each kind is recognised by in a frame that came in. */
export const INBOUND_ADDRESS: Readonly<
    Record<InboundKind, (message: Addressed) => string | undefined>
> = {
    [MESSAGE_ITEM_KIND]: (message) => message.channel,
    [SOCKETIO_MESSAGE_ITEM_KIND]: eventOfMessage,
    [MQTT_MESSAGE_ITEM_KIND]: (message) => message.topic,
    [STOMP_MESSAGE_ITEM_KIND]: (message) => message.destination,
};

type Frame = {
    direction: string;
    data: string;
    event?: string | undefined;
    /** How hard a broker delivered it; only a broker says it. */
    qos?: number | undefined;
    /** The headers or properties a broker carries beside the payload. */
    properties?: object | undefined;
    replyTo?: string | undefined;
    binary?: boolean | undefined;
    /** How many arguments the event carried, when it was not exactly one. */
    args?: number | undefined;
    /** The one argument was a string that also reads as a number, a boolean or a null. */
    asString?: boolean | undefined;
};

/** What a named event carried of its own: not an answer to an emission, and text, not bytes. */
function carriesPayload({ event, replyTo, binary }: Frame): boolean {
    return event !== undefined && replyTo === undefined && binary !== true;
}

/**
 * Whether a frame is one a schema judges: it came in and it is the payload of a named event,
 * whatever its form, or else reads as a JSON object. A view that cannot wait passes the size
 * past which it leaves a frame alone.
 */
export function judgeableFrame(frame: Frame, limit = Number.POSITIVE_INFINITY): boolean {
    const { direction, data, args } = frame;

    if (direction !== 'in' || data.length > limit) {
        return false;
    }

    return carriesPayload(frame) ? args !== 0 : data.startsWith('{');
}

function readsAsJson(data: string): boolean {
    try {
        JSON.parse(data);

        return true;
    } catch {
        return false;
    }
}

/** The JSON a schema reads: the one string an event carried is written back as the string it is. */
export function judgedPayload(frame: Frame): string {
    const { data, args, asString } = frame;

    if (!carriesPayload(frame) || args !== undefined) {
        return data;
    }

    return asString === true || !readsAsJson(data) ? JSON.stringify(data) : data;
}

/** What a transport that names its events calls one: by what else the frame carries. */
function namedKindOf({ qos, properties }: Frame): InboundKind {
    // Only a message of MQTT says how hard it was delivered: its name is a topic.
    if (qos !== undefined) {
        return MQTT_MESSAGE_ITEM_KIND;
    }

    // With headers and no delivery grade it is of STOMP: its name is a destination.
    return properties === undefined ? SOCKETIO_MESSAGE_ITEM_KIND : STOMP_MESSAGE_ITEM_KIND;
}

/**
 * Which message judges an incoming frame: the one of the event the transport named, else the one
 * of the channel the payload names.
 */
export function inboundAddressOf(frame: Frame): { kind: InboundKind; channel: string } | null {
    const { data, event } = frame;

    if (event !== undefined) {
        return { kind: namedKindOf(frame), channel: event };
    }

    // Asked only to judge, never while a row is drawn: a frame of any size names its message.
    const channel = eventNameOf(data, Number.POSITIVE_INFINITY);

    return channel === null ? null : { kind: MESSAGE_ITEM_KIND, channel };
}

/** A saved message of a workspace, as much of it as says when it is asked. */
export type InboundCandidate = { path: string; direction?: 'incoming' | undefined };

function itemsOf(nodes: readonly CollectionNode[], kind: InboundKind): InboundCandidate[] {
    return nodes.flatMap((node) => {
        if (node.kind !== 'item') {
            return itemsOf(node.children, kind);
        }

        return node.itemKind === kind ? [node] : [];
    });
}

/**
 * The messages of one kind in the order they are asked which of them owns a frame: those the
 * server sends first, since a message of the client with the same address says the shape of
 * what leaves.
 */
export function inboundCandidates(
    nodes: readonly CollectionNode[],
    kind: InboundKind,
): InboundCandidate[] {
    return itemsOf(nodes, kind).sort(
        (one, other) =>
            Number(other.direction === 'incoming') - Number(one.direction === 'incoming'),
    );
}
