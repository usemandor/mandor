import { serverAnswerOf } from './server-answer.js';
import type { SocketFailureReason } from './socket-failure-reason.js';

/** Advice Node appends about its own flags, which nobody can follow from here. */
const NODE_ADVICE =
    /; if the root CA is installed locally, try running Node\.js with --use-system-ca/u;

/**
 * What the libraries raised, in words, each attempt once: Node fails a name with several
 * addresses with an aggregate that has no message of its own. None when they say nothing.
 */
export function libraryWordsOf(cause: unknown): string | undefined {
    const attempts: readonly unknown[] = cause instanceof AggregateError ? cause.errors : [];
    const said = [cause, ...attempts].flatMap((one) =>
        one instanceof Error ? [one.message.replace(NODE_ADVICE, '').trim()] : [],
    );
    const words = [...new Set(said.filter((line) => line !== ''))];

    return words.length > 0 ? words.join('; ') : undefined;
}

/**
 * What a failed attempt is explained with beyond its reason: what the server answered for itself
 * or, for a failure there is no name for, what the library said, so that none is left mute.
 */
export function failureAnswerOf(reason: SocketFailureReason, cause: unknown): string | undefined {
    const answered = serverAnswerOf(cause);

    if (answered !== undefined || reason !== 'unknown') {
        return answered;
    }

    return libraryWordsOf(cause);
}
