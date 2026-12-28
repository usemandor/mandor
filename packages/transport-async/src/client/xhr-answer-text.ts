import { fieldOf } from './error-chain.js';
import { httpAnswerText } from './http-answer-text.js';

/** The first status that is no success: below it the request itself was answered as asked. */
const REFUSED_STATUS = 300;

/** What the XHR of the engine keeps of an answer: its headers and its body are always text. */
type Answered = { status: number; getAllResponseHeaders: () => string; responseText: string };

function isRefused(xhr: unknown): xhr is Answered {
    const status = fieldOf(xhr, 'status');

    return (
        typeof status === 'number' &&
        status >= REFUSED_STATUS &&
        typeof fieldOf(xhr, 'getAllResponseHeaders') === 'function'
    );
}

/**
 * The answer a polling request of the engine got, when it was a refusal: its XHR keeps the
 * status, the headers and the body. Nothing for one that never got an answer.
 */
export function xhrAnswerText(xhr: unknown): string | undefined {
    if (!isRefused(xhr)) {
        return undefined;
    }

    return httpAnswerText({
        status: xhr.status,
        headers: xhr
            .getAllResponseHeaders()
            .split(/\r?\n/u)
            .filter((line) => line !== ''),
        body: xhr.responseText,
    });
}
