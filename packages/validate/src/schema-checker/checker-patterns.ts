import type { Draft } from 'json-schema-library';

import { patternMatcher } from '../compile-schema/pattern-matcher.js';

type Keyword = Draft['keywords'][number];
type Read = NonNullable<Keyword['parse']>;
type Node = Parameters<Read>[0];

/** What each keyword that holds a pattern compiled, told to check with the app's regex. */
const MATCHED: Partial<Record<string, (node: Node) => void>> = {
    pattern: (node) => {
        const written: unknown = node.schema['pattern'];

        if (node.pattern !== undefined && typeof written === 'string') {
            node.pattern = patternMatcher(written);
        }
    },
    patternProperties: (node) => {
        node.patternProperties?.forEach((named) => {
            named.pattern = patternMatcher(named.name);
        });
    },
};

function matching(keyword: Keyword): Keyword {
    const { parse } = keyword;
    const matched = MATCHED[keyword.keyword];

    if (parse === undefined || matched === undefined) {
        return keyword;
    }

    const own: Read = (node) => {
        const problems = parse(node);

        matched(node);

        return problems;
    };

    return { ...keyword, parse: own };
}

/**
 * The keywords of a draft that check a `pattern` and the names of `patternProperties` as the app
 * reads them: the library runs each whole, and one that opens with lookaheads can run away whole.
 */
export function withOwnPatterns(keywords: Draft['keywords']): Draft['keywords'] {
    return keywords.map(matching);
}
