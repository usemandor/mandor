import type { RequestExample, ResponseExample } from '../request/request-example.js';

/** All the chain has to say of the responses: the ones a level declares. */
export type ResponseLevel = { settings: { responses?: readonly ResponseExample[] | undefined } };

/** A response a request may get, and the level it comes from; null when it is its own. */
export type RequestResponse<L> = { example: RequestExample; from: L | null };

/** What a request says of its responses: its own, and the codes it does not take from above. */
type Asking = {
    examples: readonly RequestExample[];
    notInheritedResponses?: readonly string[] | undefined;
};

/** A status as two are compared: `4xx` and `4XX` are one. */
export function responseCodeOf(status: string): string {
    return status.trim().toUpperCase();
}

/** The responses of a level of the codes nobody closer spoke for. */
function handedBy<L extends ResponseLevel>(
    level: L,
    taken: ReadonlySet<string>,
): RequestResponse<L>[] {
    return (level.settings.responses ?? [])
        .filter((example) => !taken.has(responseCodeOf(example.status)))
        .map((example) => ({ example, from: level }));
}

/**
 * The responses of a request, `levels` the closest first as the chain is read: its own, always
 * and first, then what the levels above hand down, a status code at a time. The closest level
 * that has a code gives all its responses of it; a code the request has one of its own, or sets
 * aside, does not come down. `401`, `4XX` and `default` are three codes: which one judges an
 * answer is `answeringExamples`'s call, the most exact first. Everything that reads the responses
 * of a request asks here, so they all agree.
 */
export function requestResponses<L extends ResponseLevel>(
    levels: readonly L[],
    { examples, notInheritedResponses = [] }: Asking,
): RequestResponse<L>[] {
    const responses: RequestResponse<L>[] = examples.map((example) => ({ example, from: null }));
    const taken = new Set(
        [...examples.map((example) => example.status), ...notInheritedResponses].map(
            responseCodeOf,
        ),
    );

    for (const level of levels) {
        const handed = handedBy(level, taken);

        responses.push(...handed);

        for (const { example } of handed) {
            taken.add(responseCodeOf(example.status));
        }
    }

    return responses;
}
