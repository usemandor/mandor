import { itemPartsOf } from '@mandor/collections';
import type { HttpResponse, RequestLine } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';

import type { SendEntry } from '../responses.slice.js';
import { answeredOf } from './answered.js';

/** Keeping the answer is offered once there is one, whole or cut. */
export function keepWhenDone(entry: SendEntry, keep: () => void): (() => void) | undefined {
    return answeredOf(entry) === undefined ? undefined : keep;
}

/**
 * Keeping the answer of a request as one of its examples, when there is an answer and a file to
 * hold it: a request saved nowhere has none, and is not offered the button.
 */
export function keepResponse(
    resource: string,
    entry: SendEntry,
    save: (resource: string, response: HttpResponse, query?: RequestLine[]) => Promise<void>,
): (() => void) | undefined {
    if (itemPartsOf(resource) === null) {
        return undefined;
    }

    const answered = answeredOf(entry);

    if (answered === undefined) {
        return undefined;
    }

    return keepWhenDone(entry, () => {
        fireAndForget(save(resource, answered.response, answered.query));
    });
}
