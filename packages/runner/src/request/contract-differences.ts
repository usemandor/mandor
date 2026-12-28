import {
    type CompiledSchema,
    type SchemaIssue,
    type UncheckedPattern,
    uncheckedPatterns,
    undocumentedFields,
} from '@mandor/validate';

import { answerRedactor, redactAnswer } from '../secret/redact-message.js';

/** One rule the answer breaks: where, what the schema asked and what came. */
export type ContractDifference = { field: string; expected: string; got: string };

/** The differences an answer is told with, and how many more there were. */
export type ContractDifferences = { differences: ContractDifference[]; more?: number };

/** How many an agent reads: past them they repeat themselves, and it pays for each. */
const TOLD = 20;

/** How much of the value that came is shown: enough to know it by. */
const SHOWN_CHARS = 200;

export const WHOLE_BODY = '(the whole body)';

function segmentsOf(path: string): string[] {
    return path
        .split('/')
        .slice(1)
        .map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'));
}

function valueAt(value: unknown, path: string): unknown {
    return segmentsOf(path).reduce<unknown>(
        (held, segment) => (held as Record<string, unknown> | undefined)?.[segment],
        value,
    );
}

function cut(text: string): string {
    return text.length > SHOWN_CHARS ? `${text.slice(0, SHOWN_CHARS)}…` : text;
}

/**
 * A secret a server repeats is hidden before the text is cut: a cut through one would leave the
 * half that no longer reads as the secret.
 */
function differenceOf(
    issue: SchemaIssue,
    value: unknown,
    hide: (text: string) => string,
): ContractDifference {
    const property = issue.params['property'];
    const missing = issue.keyword === 'required' && property !== undefined;
    const path = missing ? `${issue.path}/${property}` : issue.path;
    const got = missing
        ? 'missing'
        : cut(hide(JSON.stringify(redactAnswer(valueAt(value, issue.path)))));

    return {
        field: path === '' ? WHOLE_BODY : hide(path),
        expected: hide(issue.message),
        got,
    };
}

export function differencesOf(issues: readonly SchemaIssue[], value: unknown): ContractDifferences {
    const hide = answerRedactor();
    const differences = issues.slice(0, TOLD).map((issue) => differenceOf(issue, value, hide));
    const more = issues.length - differences.length;

    return more === 0 ? { differences } : { differences, more };
}

/** The fields of an answer its schema does not name, told up to the same ceiling. */
export type UndocumentedFields = { undocumentedFields?: string[]; undocumentedMore?: number };

export function undocumentedOf(schema: CompiledSchema, value: unknown): UndocumentedFields {
    const found = undocumentedFields(schema, value);

    if (found.length === 0) {
        return {};
    }

    const hide = answerRedactor();
    const told = found.slice(0, TOLD).map(hide);
    const more = found.length - told.length;

    return { undocumentedFields: told, ...(more === 0 ? {} : { undocumentedMore: more }) };
}

/** The patterns of a schema no value was checked against, told up to the same ceiling. */
export type UncheckedPatterns = { uncheckedPatterns?: UncheckedPattern[]; uncheckedMore?: number };

export function uncheckedOf(schema: string): UncheckedPatterns {
    const found = uncheckedPatterns(schema);

    if (found.length === 0) {
        return {};
    }

    const hide = answerRedactor();
    const told = found.slice(0, TOLD).map(({ field, pattern }) => ({
        field: field === '' ? WHOLE_BODY : hide(field),
        pattern: hide(pattern),
    }));
    const more = found.length - told.length;

    return { uncheckedPatterns: told, ...(more === 0 ? {} : { uncheckedMore: more }) };
}
