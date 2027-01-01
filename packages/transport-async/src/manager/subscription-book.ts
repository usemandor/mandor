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
};

export function emptySubscriptionBook(): SubscriptionBook {
    return { held: new Map(), pending: new Set() };
}

/** Nothing more is said of a connection that is going away, and nothing is asked for again. */
export function forgetSubscriptions({ held, pending }: SubscriptionBook): void {
    held.clear();
    pending.clear();
}
