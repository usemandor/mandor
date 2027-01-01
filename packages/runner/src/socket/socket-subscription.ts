import type { SubscriptionEntry } from '@mandor/schema';

import { sentLinesOf } from './sent-lines.js';
import type { SocketSubscription } from './socket-requests.js';

/** What STOMP is asked besides the destination, its headers resolved. */
function stompOf(
    { ack, headers }: NonNullable<SubscriptionEntry['stomp']>,
    resolve: (text: string) => string,
): SocketSubscription['stomp'] {
    const sent = sentLinesOf(headers, resolve);

    return {
        ...(ack === undefined ? {} : { ack }),
        ...(sent.length === 0 ? {} : { headers: sent }),
    };
}

/** A subscription as its broker is asked for it: the filter resolved, beside how it was written. */
export function socketSubscriptionOf(
    entry: SubscriptionEntry,
    resolve: (text: string) => string,
): SocketSubscription {
    return {
        written: entry.destination,
        destination: resolve(entry.destination),
        ...(entry.mqtt === undefined ? {} : { mqtt: entry.mqtt }),
        ...(entry.stomp === undefined ? {} : { stomp: stompOf(entry.stomp, resolve) }),
    };
}

/** What an open asks its broker for: the subscriptions that are on. With none, no key. */
export function subscriptionsFieldOf(
    entries: readonly SubscriptionEntry[] = [],
    resolve: (text: string) => string,
): { subscriptions?: SocketSubscription[] } {
    const subscriptions = entries
        .filter((entry) => entry.enabled)
        .map((entry) => socketSubscriptionOf(entry, resolve));

    return subscriptions.length === 0 ? {} : { subscriptions };
}
