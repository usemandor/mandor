import {
    asRecord,
    listAt,
    textAt,
    followedSchemaText,
    INTEROP_PARAMETER_PLACES,
    type InteropParameter,
    type InteropParameterPlace,
} from '@mandor/interop-core';
import { literalEscapes, literalQueryText } from '@mandor/schema';

import { sentValues } from './parameter-serialization.js';

/**
 * The parameters of an operation: those of its path item and its own, and when both name the
 * same one — same name, same place — the operation's wins. The order is the order they were
 * first written.
 */
export function parametersOf(
    item: Record<string, unknown>,
    operation: Record<string, unknown>,
    declared: Record<string, unknown> = {},
): InteropParameter[] {
    const merged = new Map<string, InteropParameter[]>();

    for (const raw of [...listAt(item, 'parameters'), ...listAt(operation, 'parameters')]) {
        const node = asRecord(raw);
        const rows = parameterRowsOf(node, declared);
        const [first] = rows;

        if (first !== undefined) {
            merged.set(`${first.in}:${String(node['name'])}`, rows);
        }
    }

    return [...merged.values()].flat();
}

/** A value of the url is literal in the document; its row is written so that it is sent so. */
const ROW_TEXT: Readonly<Partial<Record<InteropParameterPlace, (text: string) => string>>> = {
    query: literalQueryText,
    path: literalEscapes,
};

/** One parameter of the document as the rows that send it: a list or an object takes several. */
function parameterRowsOf(
    node: Record<string, unknown>,
    document: Record<string, unknown>,
): InteropParameter[] {
    const written = textAt(node, 'name');
    const place = placeOf(node['in']);

    if (written === undefined || place === undefined) {
        return [];
    }

    const { values, explode } = sentValues(node, place);

    return values.map(({ name, text, schema }) => ({
        // Only the query names keys: one is written for the url as its values are.
        name: name === written ? name : literalQueryText(name),
        in: place,
        // A path parameter is never optional, whatever the document says: the path breaks without it.
        required: place === 'path' || node['required'] === true,
        value: ROW_TEXT[place]?.(text) ?? text,
        schema: followedSchemaText(schema, document),
        description: nonEmpty(textAt(node, 'description')),
        ...(explode && { explode }),
    }));
}

function nonEmpty(text: string | undefined): string | undefined {
    return text === '' ? undefined : text;
}

function placeOf(value: unknown): InteropParameterPlace | undefined {
    return INTEROP_PARAMETER_PLACES.find((place) => place === value);
}
