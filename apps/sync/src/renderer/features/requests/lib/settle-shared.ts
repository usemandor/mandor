import type { ResponseAnswer } from '@mandor/models';
import { uniqueExampleName, type RequestExample } from '@mandor/schema';

import { sameDraft } from './same-draft.js';

/** What of a change to the examples of a request belongs to shared responses. */
export type SettledExamples = {
    examples: RequestExample[];
    /** The shared responses the change answers differently. */
    written: { name: string; answer: ResponseAnswer }[];
    /** The shared responses an example stopped calling to say something of its own. */
    detached: string[];
};

/** What an example says of itself and its request, which a shared response does not hold. */
const NOT_ANSWERED: ReadonlySet<string> = new Set(['$ref', 'name', 'request']);

/** What an example answers, apart from what is of its request. */
export function answerOfExample(example: RequestExample): ResponseAnswer {
    const answered = Object.entries(example).filter(([key]) => !NOT_ANSWERED.has(key));

    return Object.fromEntries(answered) as ResponseAnswer;
}

type Change = { entry: RequestExample; was: RequestExample; ref: string };

/**
 * The example saying its own answer, whatever answered it. One that called a response nobody has
 * gets the blank answer of a new one.
 */
export function ownExample(entry: RequestExample): RequestExample {
    const { $ref, ...content } = entry;

    return $ref !== undefined && content.status === ''
        ? { ...content, contentType: 'application/json', status: '200' }
        : content;
}

/** A shared response says an answer and no more: a change of the request is the example's own. */
function own(entry: RequestExample, after: readonly RequestExample[]): RequestExample {
    const others = after.filter((each) => each !== entry);

    return { ...ownExample(entry), name: uniqueExampleName(others, entry.name) };
}

function settleOne(
    { entry, ref, was }: Change,
    after: readonly RequestExample[],
    settled: SettledExamples,
): RequestExample {
    if (entry.request !== undefined) {
        settled.detached.push(ref);

        return own(entry, after);
    }

    const answer = answerOfExample(entry);

    if (!sameDraft(answer, answerOfExample(was))) {
        settled.written.push({ name: ref, answer });
    }

    return entry;
}

/**
 * Reads a change of the examples of a request for what it says of the shared ones: the file of
 * the request keeps only their names, so whatever else changed goes to the response, or makes the
 * example its own. Nothing typed is left nowhere.
 */
export function settleShared(
    before: readonly RequestExample[],
    after: readonly RequestExample[],
): SettledExamples {
    const settled: SettledExamples = { examples: [], written: [], detached: [] };

    for (const entry of after) {
        const ref = entry.$ref;
        const was = ref === undefined ? undefined : before.find((each) => each.$ref === ref);
        const kept =
            ref === undefined || was === undefined || was === entry
                ? entry
                : settleOne({ entry, ref, was }, after, settled);

        settled.examples.push(kept);
    }

    return settled;
}
