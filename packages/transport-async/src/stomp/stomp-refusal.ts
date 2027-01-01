import { boundedAnswer } from '../client/http-answer-text.js';
import { headerOf, type StompFrame } from './stomp-frame.js';
import { StompRefusedError } from './stomp-refused-error.js';
import { utf8Of } from './utf8-text.js';

/**
 * STOMP has no codes: a broker says in words that it did not take who asked. These are the words
 * of RabbitMQ, Artemis and ActiveMQ.
 */
const CREDENTIALS =
    /auth|credential|password|passcode|login|access.?(?:refused|denied)|validate user|security|forbidden/iu;

function textOf(body: Uint8Array): string {
    return utf8Of(body) ?? `(${String(body.length)} bytes that are not text)`;
}

/**
 * The header is a title and the body the reason: as one line when the body is one, so that whoever
 * reads only the first line of an answer reads the reason too.
 */
function answerOf(summary: string, body: string): string {
    if (summary === '' || (!body.includes('\n') && body.includes(summary))) {
        return body;
    }

    const between = body.includes('\n') ? '\n\n' : ': ';

    return body === '' ? summary : `${summary}${between}${body}`;
}

/** What an ERROR frame says. */
export function refusalOf(frame: StompFrame): StompRefusedError {
    const summary = headerOf(frame, 'message') ?? '';
    const answer = answerOf(summary, textOf(frame.body).trim());

    return new StompRefusedError(summary, boundedAnswer(answer));
}

/** Whether the server turned down who asked, which asking again does not mend. */
export function refusesCredentials({ answer }: StompRefusedError): boolean {
    return CREDENTIALS.test(answer);
}
