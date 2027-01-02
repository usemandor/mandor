import { responseKindOf } from '../../../response/lib/body-views.js';
import type { SendOutcome } from '../responses.slice.js';

/** A stream of events the user stopped is no failure: the line at the foot of its list says it. */
export function isStoppedStream(entry: Extract<SendOutcome, { state: 'failed' }>): boolean {
    const { error, response } = entry;

    return (
        error === 'request-aborted' &&
        response !== undefined &&
        responseKindOf(response) === 'events'
    );
}
