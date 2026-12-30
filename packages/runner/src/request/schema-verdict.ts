import { isJsonType } from '@mandor/schema';
import {
    compileSchema,
    loadSchemaChecker,
    type NamedSchemas,
    refusesText,
    type SchemaIssue,
    validateValue,
} from '@mandor/validate';

import { judgedSchema } from '../named-model/judged-schema.js';
import {
    type ContractDifferences,
    differencesOf,
    uncheckedOf,
    undocumentedOf,
    WHOLE_BODY,
} from './contract-differences.js';
import { type Judged, judgedText } from './judged-body.js';

/**
 * Why a text of a type that is not JSON was not judged by a schema that asks for something else
 * than a text. Nobody can judge it, so a strict run holds nothing against an answer that says it.
 */
export const BEYOND_SCHEMA_NOTE =
    'The example declares a type that is not JSON, so its schema cannot judge this text.';

const PARTLY_CHECKED = 'What was checked matches; the patterns listed were not.';

/** What a schema says of a value. */
export type SchemaVerdict = Partial<ContractDifferences> &
    ReturnType<typeof uncheckedOf> & {
        result: 'matches' | 'differs' | 'no-schema' | 'unchecked';
        note?: string;
        undocumentedFields?: string[];
        undocumentedMore?: number;
        missingHeaders?: string[];
    };

type Schema = ReturnType<typeof judgedSchema>;

/** A body there is something to judge in. */
type Readable = Exclude<Judged, { unchecked: string }>;

/** The sentences there are to say, as one note. */
export function joinedNote(...sentences: (string | undefined)[]): { note?: string } {
    const note = sentences.filter(Boolean).join(' ');

    return note === '' ? {} : { note };
}

/**
 * The verdict of the issues a body gave, with what was left out of the check: a body that broke
 * nothing that was looked at does not match while something was not.
 */
function verdictOfIssues(
    issues: SchemaIssue[],
    { value, note }: { value: unknown; note?: string },
    { text, skipped }: Schema,
): SchemaVerdict {
    const left = uncheckedOf(text);
    const told = { ...joinedNote(note, skipped), ...left };

    if (issues.length > 0) {
        return { result: 'differs', ...told, ...differencesOf(issues, value) };
    }

    if (left.uncheckedPatterns !== undefined) {
        return { result: 'unchecked', ...told, ...joinedNote(note, skipped, PARTLY_CHECKED) };
    }

    return { result: skipped === undefined ? 'matches' : 'unchecked', ...told };
}

/** Whether a text of that declared type is one the schema has no way to judge. */
function beyondSchema(schema: Schema, body: Readable, declared: string): boolean {
    // Only a body that did not read as JSON carries a note.
    const asText = 'value' in body && body.note !== undefined;

    return asText && declared !== '' && !isJsonType(declared) && refusesText(schema.text);
}

/**
 * The verdict of a schema that can be read on a body that can be judged, of the type its
 * example declares, empty when it declares none.
 */
export async function judgedBySchema(
    schema: Schema,
    body: Readable,
    declared: string,
): Promise<SchemaVerdict> {
    await loadSchemaChecker();

    const compiled = compileSchema(schema.text);

    if (!compiled.ok) {
        // Loaded above, a schema that does not compile never waits: it says why.
        return { result: 'unchecked', ...('message' in compiled && { note: compiled.message }) };
    }

    if ('empty' in body) {
        const difference = { field: WHOLE_BODY, expected: 'a body', got: 'an empty body' };

        return { result: 'differs', differences: [difference] };
    }

    if (beyondSchema(schema, body, declared)) {
        return { result: 'unchecked', ...joinedNote(BEYOND_SCHEMA_NOTE, schema.skipped) };
    }

    const issues = validateValue(compiled.schema, body.value);

    if (issues === null) {
        return { result: 'unchecked', note: 'The schema could not be applied to the answer.' };
    }

    // The fields of a model that was not judged by would all read as undocumented.
    const extra = schema.skipped === undefined ? undocumentedOf(compiled.schema, body.value) : {};

    return { ...verdictOfIssues(issues, body, schema), ...extra };
}

/** A text —a frame on its way out, an example— against the schema written for it. */
export async function textContract(
    schema: string,
    text: string,
    models?: NamedSchemas,
    declared = '',
): Promise<SchemaVerdict> {
    const body = judgedText(text);

    return 'unchecked' in body
        ? { result: 'unchecked', note: body.unchecked }
        : judgedBySchema(judgedSchema(schema, models), body, declared);
}
