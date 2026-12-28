import { schemaOf, type CompiledSchema } from '../compiled-schema/compiled-schema.js';
import { valueNestsTooDeep } from '../json-nesting/json-nesting.js';

import { issueOf } from './issue-of.js';
import type { SchemaIssue } from './schema-issue.js';

/**
 * Every way the value does not meet the schema; none when it does, and `null` when it could not
 * be checked, which is never the same as meeting it: a box this package did not make, a value
 * nested past what a document is read at, or one the checker fails on, as a loop through `$id`s
 * that overflows it. It never throws.
 */
export function validateValue(schema: CompiledSchema, value: unknown): SchemaIssue[] | null {
    try {
        return checkedValue(schema, value);
    } catch {
        return null;
    }
}

/** The checker walks a value by recursion: a deeper one than a document is read at would overflow. */
function checkedValue(schema: CompiledSchema, value: unknown): SchemaIssue[] | null {
    const read = schemaOf(schema);

    if (read === undefined || valueNestsTooDeep(value)) {
        return null;
    }

    const issues = read.node.validate(value).errors.map((error) => issueOf(error, read.places));

    // Draft 4 wrote an exclusive bound as a flag beside the bound, and the checker reads the
    // pair twice: one refusal is said once.
    return issues.filter(
        (issue, index) => issues.findIndex((other) => sameIssue(issue, other)) === index,
    );
}

function sameIssue(one: SchemaIssue, other: SchemaIssue): boolean {
    return one.path === other.path && one.message === other.message;
}
