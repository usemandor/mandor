import type { Draft } from 'json-schema-library';

type Keyword = Draft['keywords'][number];
type Judged = Parameters<NonNullable<Keyword['validate']>>[0]['node'];
type Read = NonNullable<Keyword['parse']>;

/** Whether a node still writes a reference, of any draft, for its check to follow. */
function refers({ $ref, schema }: Judged): boolean {
    const written: unknown[] = [$ref, schema['$dynamicRef'], schema['$recursiveRef']];

    return written.some((ref) => ref !== undefined && ref !== null);
}

/**
 * The library reads the top of a schema without an `$id` as `#` and what hangs right under it as
 * the empty address, takes the two for two documents, and files the pointers each part counts
 * from itself as if they were counted from the top: `#/$defs/X` then reads the `X` of whichever
 * model came first. Here the top takes the address its parts have.
 */
function asOneDocument(parse: Read): Read {
    return (node) => {
        const problems = parse(node);

        if (node.parent === undefined && node.$id === '#') {
            node.$id = '';
        }

        return problems;
    };
}

/**
 * The library takes the reference off a node it reduced, having merged what it pointed at into
 * it, and keeps the check that follows it: with nothing to follow, that check judges the same
 * node again for ever. Here it says nothing of a node without a reference.
 */
function followingWhatIsWritten(keyword: Keyword): Keyword {
    const { parse, validate } = keyword;

    if (keyword.keyword !== '$ref' || parse === undefined || validate === undefined) {
        return keyword;
    }

    const own: NonNullable<Keyword['validate']> = (options) =>
        refers(options.node) ? validate(options) : undefined;

    // The library merges and keeps the checks of two schemas by what hangs from them.
    return { ...keyword, parse: asOneDocument(parse), validate: Object.assign(own, validate) };
}

/** The keywords of a draft with a `$ref` read from the top of its schema, and a check that ends. */
export function withFollowedRefs(keywords: Draft['keywords']): Draft['keywords'] {
    return keywords.map(followingWhatIsWritten);
}
