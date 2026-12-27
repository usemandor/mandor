import type { OutlineLoss } from './outline-kind.js';

/** What a format says of what it writes as a server of the document, which holds an address and little else. */
export type ServerNotes = {
    connection?: OutlineLoss;
    environment?: OutlineLoss;
    /** Why an environment that says no address is no server, and does not leave. */
    noAddress?: OutlineLoss;
};

/**
 * What the outline says of an environment the format writes as a server: what it keeps, or why it
 * is none. `says` is whether it says an address of the requests, as the servers take it.
 */
export function environmentServerNoteOf(
    { environment: kept, noAddress }: ServerNotes = {},
    says = false,
): { unkept: OutlineLoss[]; reason?: OutlineLoss } {
    if (!says && noAddress !== undefined) {
        return { unkept: [], reason: noAddress };
    }

    return { unkept: kept === undefined ? [] : [kept] };
}
