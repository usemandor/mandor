import {
    exampleKeys,
    requestResponses,
    type FolderChainLevel,
    type ResponseExample,
} from '@mandor/schema';

/** A response a request may get, and where it is written. */
export type PossibleResponse = {
    example: ResponseExample;
    /** Tells it apart from every other in the list. */
    id: string;
    /** The key it is known by where it is written. */
    key: string;
    /** The level above it comes from; null when it is written on the request. */
    level: { name: string; path: string | null } | null;
};

/** The key of a response among those written beside it. */
function keyAmong(written: readonly ResponseExample[], example: ResponseExample): string {
    return exampleKeys(written)[written.indexOf(example)] ?? '';
}

/**
 * Everything a request may get: its own first, then what the levels above hand down. A code set
 * aside does not come, as it does not when an answer is judged.
 */
export function possibleResponses(
    chain: readonly FolderChainLevel[],
    request: Parameters<typeof requestResponses>[1],
): PossibleResponse[] {
    return requestResponses(chain, request).map(({ example, from }) => {
        if (from === null) {
            const key = keyAmong(request.examples, example);

            return { example, id: `own:${key}`, key, level: null };
        }

        const path = 'path' in from.place ? from.place.path : null;
        const key = keyAmong(from.settings.responses ?? [], example);

        return { example, id: `from:${path ?? ''}:${key}`, key, level: { name: from.name, path } };
    });
}
