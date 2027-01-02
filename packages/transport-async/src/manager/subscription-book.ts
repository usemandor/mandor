import type { Subscription } from '../client/subscriptions-channel.js';

/** One subscription a connection holds: what was asked, and what the broker made of it. */
export type HeldSubscription = {
    subscription: Subscription;
    /** The broker took it at least once. */
    confirmed: boolean;
    /** Asked again on a newer line, and not granted since. */
    owed: boolean;
};

/** A request the broker has not answered yet. */
export type AskedSubscription = { destination: string; resumed?: true };

/** The subscriptions of a connection: what a new line asks for again, and what is still open. */
export type SubscriptionBook = {
    held: Map<string, HeldSubscription>;
    pending: Set<AskedSubscription>;
    /** Destinations switched off that no broker has been heard to drop. Never also held. */
    ended: Set<string>;
};

export function emptySubscriptionBook(): SubscriptionBook {
    return { held: new Map(), pending: new Set(), ended: new Set() };
}

/**
 * Takes note of a subscription nobody can be asked for yet: the next line to open asks for it.
 * What the connection opens with starts here, and so does what is switched on while it is away.
 */
export function oweSubscription(
    { held, ended }: SubscriptionBook,
    subscription: Subscription,
): void {
    ended.delete(subscription.destination);
    held.set(subscription.destination, { subscription, confirmed: false, owed: true });
}

export function oweSubscriptions(
    book: SubscriptionBook,
    subscriptions: readonly Subscription[] = [],
): void {
    for (const subscription of subscriptions) {
        oweSubscription(book, subscription);
    }
}

/** What a destination is to be from the next line on: owed as given, or ended with none. */
export function rememberIn(
    book: SubscriptionBook,
    destination: string,
    subscription?: Subscription,
): void {
    if (subscription === undefined) {
        book.held.delete(destination);
        book.ended.add(destination);
    } else {
        oweSubscription(book, subscription);
    }
}

/** Nothing more is said of a connection that is going away, and nothing is asked for again. */
export function forgetSubscriptions({ held, pending, ended }: SubscriptionBook): void {
    ended.clear();
    held.clear();
    pending.clear();
}
