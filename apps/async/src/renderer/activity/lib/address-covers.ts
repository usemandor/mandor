import { type ConnectionTransport, topicMatches } from '@mandor/schema';

/** The transports whose addresses are compared whole: a STOMP destination has no wildcards. */
export const COMPARED_WHOLE: Readonly<Partial<Record<ConnectionTransport, true>>> = { stomp: true };

/** Whether what arrived at an address came in through a subscription to a filter. */
export function addressCovers(filter: string, address: string | undefined, whole = false): boolean {
    if (address === undefined) {
        return false;
    }

    if (whole) {
        return filter === address;
    }

    return topicMatches(filter, address);
}
