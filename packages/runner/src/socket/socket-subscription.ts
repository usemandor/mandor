import type { SubscriptionEntry } from '@mandor/schema';

import type { SocketSubscription } from './socket-requests.js';

/** A subscription as its broker is asked for it: the filter resolved, beside how it was written. */
export function socketSubscriptionOf(
    entry: SubscriptionEntry,
    resolve: (text: string) => string,
): SocketSubscription {
    return {
        written: entry.destination,
        destination: resolve(entry.destination),
        ...(entry.mqtt === undefined ? {} : { mqtt: entry.mqtt }),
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
