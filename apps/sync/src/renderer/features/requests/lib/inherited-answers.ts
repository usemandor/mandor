import { requestResponses, type FolderChainLevel, type RequestExample } from '@mandor/schema';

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

        const path = 'path' in from.place ? from.place.path : '';
        const key = `from:${path}:${example.status}:${example.name}`;

        return [{ example, key, level: from.name }];
    });
}
