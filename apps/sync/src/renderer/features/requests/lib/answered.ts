import type { HttpResponse } from '@mandor/schema';

import type { SendEntry, SendOutcome } from '../responses.slice.js';

/** A send that brought a response: a whole one, or what arrived before it failed. */
export type SendWithResponse = SendOutcome & { response: HttpResponse };

/** The entry, once there is a response to draw, to keep or to read. */
export function answeredOf(entry: SendEntry): SendWithResponse | undefined {
    if (entry.state === 'idle' || entry.state === 'sending') {
        return undefined;
    }

    return entry.response === undefined ? undefined : { ...entry, response: entry.response };
}
