import { topicMatches } from '@mandor/schema';

/** What a frame says of how it arrived: the address it names and what its subscription asked. */
export type Arrival = { event?: string | undefined; subscribedTo?: string | undefined };

/**
 * Whether a frame came in through a subscription to a filter: by what the subscription that
 * brought it asked for, where the broker says which did, else by the address it names. A broker's
 * own pattern, or an address it words another way, never reads as the filter.
 */
export function cameThrough(filter: string, { event, subscribedTo }: Arrival): boolean {
    if (subscribedTo !== undefined) {
        return filter === subscribedTo;
    }

    return event !== undefined && topicMatches(filter, event);
}
