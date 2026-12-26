import type { Environment } from '@mandor/schema';

import type { OutlineLoss } from './outline-kind.js';
import { tellableValueOf } from './templated-url.js';

/** What a format says of what it writes as a server of the document, which holds an address and little else. */
export type ServerNotes = {
    connection?: OutlineLoss;
    environment?: OutlineLoss;
    /** Why an environment that says no address is no server, and does not leave. */
    noAddress?: OutlineLoss;
};

/**
 * What the outline says of an environment the format writes as a server: what it keeps, or why it
 * is none. It is one when it gives a value to some variable that stands before the path of a
 * request, `baseUrl` when no request has one.
 */
export function environmentServerNoteOf(
    environment: Environment,
    { environment: kept, noAddress }: ServerNotes = {},
    names: readonly string[] = [],
): { unkept: OutlineLoss[]; reason?: OutlineLoss } {
    const asked = names.length === 0 ? ['baseUrl'] : names;
    const says = asked.some((name) => (tellableValueOf(name, environment.variables) ?? '') !== '');

    if (!says && noAddress !== undefined) {
        return { unkept: [], reason: noAddress };
    }

    return { unkept: kept === undefined ? [] : [kept] };
}
