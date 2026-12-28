import type { RequestFormField, RequestLine } from '@mandor/schema';

import { exactJsonText } from '../format/exact-json-text.js';
import { exactParse } from '../format/exact-parse.js';
import { declaredSchemaOf } from './row-schema.js';

/** A row of a form: a line, and in a multipart one whether it names a file. */
type FormRow = RequestLine & { kind?: RequestFormField['kind'] };

/** What a form sends: each name once, with a list for one it sends several times. */
export function formValueOf(fields: readonly FormRow[]): string {
    const sent = byName(fields.filter(({ enabled }) => enabled)).map(([name, rows]) => {
        const values = rows.map(({ value }) => value);

        return [name, values.length > 1 ? values : values[0]];
    });

    return JSON.stringify(Object.fromEntries(sent), null, 2);
}

/**
 * The schema of a form whose request writes none: what its rows say of each field, the ones
 * switched off included, which are optionals somebody documented.
 */
export function formSchemaOf(fields: readonly FormRow[]): string | undefined {
    const named = byName(fields);

    if (named.length === 0) {
        return undefined;
    }

    const required = named.filter(([, rows]) => rows.some(isRequired)).map(([name]) => name);

    return exactJsonText({
        type: 'object',
        properties: Object.fromEntries(named.map(([name, rows]) => [name, propertyOf(rows)])),
        ...(required.length > 0 && { required }),
    });
}

/** The rows of each name, in the order the names were first written. */
function byName(fields: readonly FormRow[]): [string, FormRow[]][] {
    const named = new Map<string, FormRow[]>();

    for (const row of fields.filter(({ key }) => key !== '')) {
        named.set(row.key, [...(named.get(row.key) ?? []), row]);
    }

    return [...named];
}

function propertyOf(rows: readonly FormRow[]): Record<string, unknown> {
    const description = rows.find((row) => row.description)?.description;
    const [item] = rows.map(itemOf);
    const isList = rows.filter(({ enabled }) => enabled).length > 1;

    return {
        ...(isList ? { type: 'array', items: item } : item),
        ...(description !== undefined && { description }),
    };
}

/** What one value of a field is: the file it names, what its row promises, else a text. */
function itemOf(row: FormRow): object {
    if (row.kind === 'file') {
        return { type: 'string', format: 'binary' };
    }

    const declared = exactParse(declaredSchemaOf(row) ?? '{"type":"string"}');

    return typeof declared === 'object' && declared !== null ? declared : {};
}

function isRequired({ required, meta }: FormRow): boolean {
    return required ?? meta?.required ?? false;
}
