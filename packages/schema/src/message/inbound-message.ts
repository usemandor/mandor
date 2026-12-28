import type { CollectionNode } from '../collection/collection-node.js';
import { eventOfMessage } from './event-of-message.js';
import { eventNameOf, isParsablePayload } from './inbound-frame.js';
import { MESSAGE_ITEM_KIND } from './message-item-kind.js';
import { SOCKETIO_MESSAGE_ITEM_KIND } from './socketio-message-item-kind.js';

/** The kinds of message a frame that came in can be judged by. */
export type InboundKind = typeof MESSAGE_ITEM_KIND | typeof SOCKETIO_MESSAGE_ITEM_KIND;

type Addressed = { name: string; channel?: string | undefined; event?: string | undefined };

/** What a saved message of each kind is recognised by in a frame that came in. */
export const INBOUND_ADDRESS: Readonly<
    Record<InboundKind, (message: Addressed) => string | undefined>
> = {
    [MESSAGE_ITEM_KIND]: (message) => message.channel,
    [SOCKETIO_MESSAGE_ITEM_KIND]: eventOfMessage,
};

type Frame = { direction: string; data: string; event?: string | undefined };

/** Whether a frame is one a schema judges: it came in and reads as a JSON object. */
export function judgeableFrame({ direction, data }: Frame): boolean {
    return direction === 'in' && isParsablePayload(data);
}

/**
 * Which message judges an incoming frame: the one of the event the transport named, else the one
 * of the channel the payload names.
 */
export function inboundAddressOf({
    data,
    event,
}: Frame): { kind: InboundKind; channel: string } | null {
    if (event !== undefined) {
        return { kind: SOCKETIO_MESSAGE_ITEM_KIND, channel: event };
    }

    const channel = eventNameOf(data);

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
