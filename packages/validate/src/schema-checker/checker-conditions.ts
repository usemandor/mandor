import type { Draft, SchemaNode } from 'json-schema-library';

type Keyword = Draft['keywords'][number];
type Judging = Parameters<NonNullable<Keyword['validate']>>[0];

/**
 * Whether an `if` of the node, or of a branch of its `allOf`, passes and writes
 * `additionalProperties`: every key was then judged by it, the ones its `properties` leave
 * included.
 */
function judgedByCondition(node: SchemaNode, options: Judging): boolean {
    const { data, pointer, path } = options;
    const condition = node.if;
    const writes =
        condition !== undefined && Object.hasOwn(condition.schema, 'additionalProperties');

    if (writes && condition.validate(data, pointer, [...path]).valid) {
        return true;
    }

    return (node.allOf ?? []).some((branch) => judgedByCondition(branch, options));
}

/**
 * The library counts what a passing `if` evaluated only when its `additionalProperties` is
 * `true`, and refuses the keys a schema there judged. Here none of them is left unevaluated.
 *
 * Its limit: an `if` reached through `$ref`, `anyOf` or `oneOf`, or one whose
 * `additionalProperties` sits deeper than the `if` itself, is still not counted, and those keys
 * are refused. Covering it is writing the library's evaluation again.
 */
function countingConditions(keyword: Keyword): Keyword {
    const { validate } = keyword;

    if (keyword.keyword !== 'unevaluatedProperties' || validate === undefined) {
        return keyword;
    }

    const own: NonNullable<Keyword['validate']> = (options) =>
        judgedByCondition(options.node, options) ? undefined : validate(options);

    return { ...keyword, validate: Object.assign(own, validate) };
}

/** The keywords of a draft whose `unevaluatedProperties` sees what a passing `if` judged. */
export function withEvaluatingConditions(keywords: Draft['keywords']): Draft['keywords'] {
    return keywords.map(countingConditions);
}
