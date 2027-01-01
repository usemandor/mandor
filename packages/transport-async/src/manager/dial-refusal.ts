import { socketFailureReasonOf } from '../client/socket-failure-reason.js';
import { SocketOpenError } from './socket-open-error.js';

/**
 * What a dial that threw turns its open down with: the refusal with its reason when it has one,
 * so the window words it like any other, and the error itself when it is no dial failure.
 */
export function dialRefusalOf(error: unknown): unknown {
    const reason = socketFailureReasonOf(error);

    if (reason === 'unknown') {
        return error;
    }

    return new SocketOpenError(reason, error);
}
