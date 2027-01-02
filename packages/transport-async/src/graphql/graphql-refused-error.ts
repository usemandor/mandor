import { boundedAnswer } from '../client/http-answer-text.js';
import { jsonAtAnyDepth } from '../client/json-at-any-depth.js';

/** The words of a `connection_error`: the `message` of its payload, or the payload as it came. */
function wordsOf(payload: unknown): string {
    const message = (payload as { message?: unknown } | null | undefined)?.message;

    if (typeof message === 'string' && message !== '') {
        return message;
    }

    if (typeof payload === 'string') {
        return payload;
    }

    return payload === undefined ? '' : jsonAtAnyDepth(payload);
}

/** The server of the old protocol answered the greeting with `connection_error`. */
export class GraphqlRefusedError extends Error {
    readonly reason = 'rejected';
    readonly answer: string;

    constructor(payload: unknown) {
        super('the server answered connection_error');
        this.name = 'GraphqlRefusedError';
        this.answer = boundedAnswer(wordsOf(payload));
    }
}
