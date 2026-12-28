import type { Draft } from 'json-schema-library';

import { isRecord } from '../validate-value/schema-issue.js';

type Keyword = Draft['keywords'][number];

/** The data each keyword that finds a child has nothing to say about. */
const ELSEWHERE = new Map<string, (data: unknown) => boolean>([
    ['additionalItems', isRecord],
    ['items', isRecord],
    ['prefixItems', isRecord],
    ['additionalProperties', Array.isArray],
    ['patternProperties', Array.isArray],
    ['properties', Array.isArray],
]);

function ownChild(keyword: Keyword): Keyword {
    const { resolve } = keyword;
    const elsewhere = ELSEWHERE.get(keyword.keyword);

    if (resolve === undefined || elsewhere === undefined) {
        return keyword;
    }

    const own: NonNullable<Keyword['resolve']> = (options) =>
        elsewhere(options.data) ? undefined : resolve(options);

    // The library merges and keeps the finders of two schemas by these two.
    return { ...keyword, resolve: Object.assign(own, resolve) };
}

/**
 * The keywords of a draft with a keyword of arrays finding no child in an object, and one of
 * objects none in an array. The library asks them all, and takes what it finds as evaluated:
 * `items` beside `unevaluatedProperties: false` let every property of an object through.
 */
export function withOwnChildren(keywords: Draft['keywords']): Draft['keywords'] {
    return keywords.map(ownChild);
}
