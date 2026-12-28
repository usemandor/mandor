import {
    exampleKeys,
    requestResponses,
    type FolderChainLevel,
    type RequestExample,
} from '@mandor/schema';

/** A response of a level above that an answer of the request may stand for. */
export type InheritedAnswer = { example: RequestExample; key: string; level: string };

/** Those the levels hand down to the request, each named with the level it comes from. */
export function inheritedAnswers(
    chain: readonly FolderChainLevel[],
    request: Parameters<typeof requestResponses>[1],
): InheritedAnswer[] {
    return requestResponses(chain, request).flatMap(({ example, from }) => {
        if (from === null) {
            return [];
        }

        return [{ example, key: keyOf(from, example), level: from.name }];
    });
}

/** Its level and its key among those written there: two written alike stay apart. */
function keyOf(level: FolderChainLevel, example: RequestExample): string {
    const written = level.settings.responses ?? [];
    const path = 'path' in level.place ? level.place.path : '';

    return `from:${path}:${exampleKeys(written)[written.indexOf(example)] ?? ''}`;
}
