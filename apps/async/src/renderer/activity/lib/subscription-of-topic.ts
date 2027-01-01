import type { Connection, SubscriptionEntry } from '@mandor/schema';

import { addressCovers, COMPARED_WHOLE } from './address-covers.js';

/** The first subscription with a color that what arrived on a topic came in through. */
export function coloredSubscriptionOf(
    connection: Connection | undefined,
    topic: string,
    filters: Readonly<Record<string, string>> = {},
): SubscriptionEntry | undefined {
    return connection?.subscriptions?.find(
        (each) =>
            each.color !== undefined &&
            each.enabled &&
            addressCovers(
                filters[each.destination] ?? each.destination,
                topic,
                COMPARED_WHOLE[connection.transport],
            ),
    );
}
