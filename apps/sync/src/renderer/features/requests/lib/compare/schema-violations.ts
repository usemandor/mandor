import { isJsonType } from '@mandor/schema';
import { compileSchema, refusesText, validateValue, type SchemaIssue } from '@mandor/validate';

/** What the schema judges: the JSON a body holds, or the body as a string when it holds none. */
function valueOf(text: string): unknown {
    try {
        return JSON.parse(text) as unknown;
    } catch {
        return text;
    }
}

/** Whether a text of that declared type is one the schema has no way to judge. */
function beyondSchema(schemaText: string, asText: boolean, declared: string): boolean {
    return asText && declared !== '' && !isJsonType(declared) && refusesText(schemaText);
}

/**
 * The rules of the schema of its status that the answer breaks, each with where the value is
 * and where the rule is. An answer that is not JSON is judged as the string it is: the HTML of a
 * gateway breaks a schema that asks for an object. No schema, or no body at all, breaks nothing.
 * A schema that cannot be read answers why, and the answer is checked against nothing. One that
 * could not be applied to the body answers `null`, which is not to say it broke nothing: so does
 * one that asks for no text, on a text of the type its example declares when that is not JSON.
 */
export function schemaViolations(
    schemaText: string | undefined,
    receivedBody: string,
    declared = '',
): SchemaIssue[] | { error: string } | null {
    if (schemaText === undefined || schemaText.trim() === '') {
        return [];
    }

    const compiled = compileSchema(schemaText);

    if ('waiting' in compiled) {
        return [];
    }

    if (!compiled.ok) {
        return { error: compiled.message };
    }

    if (receivedBody.trim() === '') {
        return [];
    }

    const value = valueOf(receivedBody);

    return beyondSchema(schemaText, value === receivedBody, declared)
        ? null
        : validateValue(compiled.schema, value);
}
