import { errorChainOf, fieldOf } from './error-chain.js';
import { boundedAnswer } from './http-answer-text.js';
import { jsonAtAnyDepth } from './json-at-any-depth.js';
import { isReasoned, isRefusal, socketFailureReasonOf } from './socket-failure-reason.js';

/** Set by whoever heard the server: a refused handshake, an ERROR, a value that cannot be sent. */
export function keptAnswerOf(value: unknown): string | undefined {
    return textOf(fieldOf(value, 'answer'));
}

/** What one link of the chain says the server answered, in the order they are asked. */
const ANSWER_OF: readonly ((value: unknown) => string | undefined)[] = [
    keptAnswerOf,
    namespaceRefusal,
    breachWords,
];

/** What the server said for itself in a failure, or nothing when it only went silent. */
export function serverAnswerOf(error: unknown): string | undefined {
    for (const each of errorChainOf(error)) {
        const answer = ANSWER_OF.map((answerOf) => answerOf(each)).find(
            (said) => said !== undefined,
        );

        if (answer !== undefined) {
            return answer;
        }
    }

    return undefined;
}

/** Which rule of the protocol a frame broke is only in the words of `ws`. */
function breachWords(value: unknown): string | undefined {
    if (isReasoned(value) || socketFailureReasonOf(value) !== 'protocol') {
        return undefined;
    }

    return textOf(fieldOf(value, 'message'));
}

/** A namespace that turned the socket down: the words of the server and the `data` with them. */
function namespaceRefusal(value: unknown): string | undefined {
    if (!(value instanceof Error) || !isRefusal(value)) {
        return undefined;
    }

    const data: unknown = Reflect.get(value, 'data');
    const written = data === undefined ? [] : [jsonAtAnyDepth(data)];

    return boundedAnswer([value.message, ...written].join('\n\n'));
}

function textOf(value: unknown): string | undefined {
    return typeof value === 'string' && value !== '' ? value : undefined;
}
