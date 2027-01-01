import { type Connection, type SubscriptionEntry, topicMatches } from '@mandor/schema';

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
            topicMatches(filters[each.destination] ?? each.destination, topic),
    );
}
