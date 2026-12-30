import type { HttpResponse } from '@mandor/schema';
import { valuePathOf } from '@mandor/ui';
import type { SchemaIssue } from '@mandor/validate';

import { answerVerdict } from './answer-verdict.js';

/** The first rule the schema still holds against the answer, and the path of its value. */
export type RemainingViolation = { path: string; rule: SchemaIssue };

/**
 * The first rule of the schema the answer still breaks, for whoever takes the answer as the
 * example and must be told the schema did not follow. Nothing when the answer keeps the schema,
 * when there is no schema, or when the schema cannot be read; `unchecked` when it could not be
 * applied to the answer.
 */
export function firstViolation(
    schema: string | undefined,
    response: HttpResponse,
    declared = '',
): RemainingViolation | 'unchecked' | undefined {
    const verdict = answerVerdict(schema, response, declared);

    if (verdict?.unapplied === true) {
        return 'unchecked';
    }

    const first = verdict?.issues[0];

    if (first === undefined) {
        return undefined;
    }

    const { leaf, trail } = valuePathOf(first.path);

    return { path: `${trail}${leaf}`, rule: first };
}
