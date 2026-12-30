import type { HttpResponse } from '@mandor/schema';
import type { SchemaIssue } from '@mandor/validate';

import { textOfResponse } from '../example-of.js';

import { schemaViolations } from './schema-violations.js';

/** The schema an answer answers to, the rules of it the answer breaks, and the body it judged. */
export type AnswerVerdict = {
    issues: SchemaIssue[];
    judged: string;
    text: string;
    /** The schema could not be applied to the body, so no rule found broken means nothing. */
    unapplied: boolean;
};

/**
 * An answer set against the schema it answers to. Nothing when there is none, or when the body
 * did not arrive whole; a schema that cannot be read breaks nothing, and its editor says why.
 * `declared` is the type the example of the schema says its answer is.
 */
export function answerVerdict(
    text: string | undefined,
    response: HttpResponse,
    declared = '',
): AnswerVerdict | undefined {
    if (text === undefined || text.trim() === '' || response.incomplete) {
        return undefined;
    }

    const judged = textOfResponse(response);
    const found = schemaViolations(text, judged, declared);

    return {
        issues: Array.isArray(found) ? found : [],
        judged,
        text,
        unapplied: found === null,
    };
}
