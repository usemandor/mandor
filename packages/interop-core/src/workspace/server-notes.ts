import type { Environment } from '@mandor/schema';

import type { OutlineLoss } from './outline-kind.js';
import { serverAddressOf } from './servers-of-environments.js';

/** What a format says of what it writes as a server of the document, which holds an address and little else. */
export type ServerNotes = {
    connection?: OutlineLoss;
    environment?: OutlineLoss;
    /** Why an environment that says no address is no server, and does not leave. */
    noAddress?: OutlineLoss;
};

/** What the outline says of an environment the format writes as a server: what it keeps, or why it is none. */
export function environmentServerNoteOf(
    environment: Environment,
    { environment: kept, noAddress }: ServerNotes = {},
): { unkept: OutlineLoss[]; reason?: OutlineLoss } {
    if (serverAddressOf(environment) === undefined && noAddress !== undefined) {
        return { unkept: [], reason: noAddress };
    }

    return { unkept: kept === undefined ? [] : [kept] };
}
