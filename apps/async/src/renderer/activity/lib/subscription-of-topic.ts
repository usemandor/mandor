import type { Connection, SubscriptionEntry } from '@mandor/schema';

import { type Arrival, cameThrough } from './address-covers.js';

/** The first subscription with a color that what arrived came in through. */
export function coloredSubscriptionOf(
    connection: Connection | undefined,
    arrival: Arrival,
    filters: Readonly<Record<string, string>> = {},
): SubscriptionEntry | undefined {
    return connection?.subscriptions?.find(
        (each) =>
            each.color !== undefined &&
            each.enabled &&
            cameThrough(filters[each.destination] ?? each.destination, arrival),
    );
}
