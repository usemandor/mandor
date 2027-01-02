import { isDeepStrictEqual } from 'node:util';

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

/** What a renewal went by: what was held as it started, and what the line before was asked. */
export type RenewedFrom = {
    held: ReadonlyMap<string, HeldSubscription>;
    asked: readonly Subscription[];
};

/**
 * Takes the subscriptions of a request made again as what the next line is owed. A filter it no
 * longer brings, as one whose variable changed, is ended. What was switched since the renewal
 * started stands as it was switched. A request that brings none of its own changes nothing.
 */
export function oweRenewed(
    book: SubscriptionBook,
    from: RenewedFrom,
    renewed: readonly Subscription[] | undefined,
): void {
    if (renewed === undefined) {
        return;
    }

    endLeftOut(book, from.held, new Set(renewed.map(({ destination }) => destination)));

    for (const subscription of renewed) {
        takeRenewed(book, from, subscription);
    }
}

function endLeftOut(
    book: SubscriptionBook,
    before: RenewedFrom['held'],
    brought: ReadonlySet<string>,
): void {
    for (const [destination, entry] of before) {
        if (!brought.has(destination) && book.held.get(destination) === entry) {
            rememberIn(book, destination);
        }
    }
}

/** One that did not change stays as it stood, turned down by its broker included. */
function takeRenewed(
    book: SubscriptionBook,
    { held, asked }: RenewedFrom,
    subscription: Subscription,
): void {
    const { destination } = subscription;
    const entry = book.held.get(destination);

    if (entry !== held.get(destination)) {
        return;
    }

    if (entry !== undefined) {
        entry.subscription = subscription;

        return;
    }

    if (!asked.some((each) => isDeepStrictEqual(each, subscription))) {
        oweSubscription(book, subscription);
    }
}

/** Nothing more is said of a connection that is going away, and nothing is asked for again. */
export function forgetSubscriptions({ held, pending, ended }: SubscriptionBook): void {
    ended.clear();
    held.clear();
    pending.clear();
}
