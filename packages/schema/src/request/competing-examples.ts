import { typeAsked } from './answer-type.js';
import { type AnsweringExample, tiedExamples } from './answering-examples.js';
import type { RequestLine } from './request-line.js';

/** What of an answer says which example it stands for. */
export type AnswerGiven = {
    status: number;
    /** The params it was asked with. */
    sent: readonly RequestLine[] | undefined;
    /** Its content type, as `arrivedType` reads it; nothing when no body came. */
    type: string | undefined;
};

function admitting<A extends AnsweringExample>(tied: A[], type: string | undefined): A[] {
    if (type === undefined) {
        return tied;
    }

    const admitted = tied.filter(({ example }) => typeAsked(example)?.admits(type) !== false);

    return admitted.length === 0 ? tied : admitted;
}

/**
 * The examples an answer is judged against: of those only the order of the file tells apart, the
 * ones that admit its content type, all when none does, and of these the ones that wrote a shape,
 * all when none did. The answer meets what it documents when it meets one of them.
 */
export function competingExamples<A extends AnsweringExample>(
    answers: readonly A[],
    { status, sent, type }: AnswerGiven,
): A[] {
    const typed = admitting(tiedExamples(answers, status, sent), type);
    const shaped = typed.filter(({ example }) => (example.schema ?? '').trim() !== '');

    return shaped.length === 0 ? typed : shaped;
}
