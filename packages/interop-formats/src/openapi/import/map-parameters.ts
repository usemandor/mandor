import {
    INTEROP_PARAMETER_PLACES,
    type InteropParameter,
    type InteropParameterPlace,
} from '@mandor/interop-core';
import { literalEscapes, literalQueryText } from '@mandor/schema';

import { asRecord, listAt, recordAt, textAt } from '../document/node-access.js';
import { exampleText } from './example-text.js';

/**
 * The parameters of an operation: those of its path item and its own, and when both name the
 * same one — same name, same place — the operation's wins. The order is the order they were
 * first written.
 */
export function parametersOf(
    item: Record<string, unknown>,
    operation: Record<string, unknown>,
): InteropParameter[] {
    const merged = new Map<string, InteropParameter[]>();

    for (const raw of [...listAt(item, 'parameters'), ...listAt(operation, 'parameters')]) {
        const rows = parameterRowsOf(asRecord(raw));
        const [first] = rows;

        if (first !== undefined) {
            merged.set(`${first.in}:${first.name}`, rows);
        }
    }

    return [...merged.values()].flat();
}

/** A value of the url is literal in the document; its row is written so that it is sent so. */
const ROW_TEXT: Readonly<Partial<Record<InteropParameterPlace, (text: string) => string>>> = {
    query: literalQueryText,
    path: literalEscapes,
};

/** One parameter of the document as the rows that send it: a list the url repeats takes several. */
function parameterRowsOf(node: Record<string, unknown>): InteropParameter[] {
    const name = textAt(node, 'name');
    const place = placeOf(node['in']);
    const schema = recordAt(node, 'schema');

    if (name === undefined || place === undefined) {
        return [];
    }

    const { texts, explode } = sentAs(node, place, schema);

    return texts.map((text) => ({
        name,
        in: place,
        // A path parameter is never optional, whatever the document says: the path breaks without it.
        required: place === 'path' || node['required'] === true,
        value: ROW_TEXT[place]?.(text) ?? text,
        schema: Object.keys(schema).length > 0 ? JSON.stringify(schema) : undefined,
        description: nonEmpty(textAt(node, 'description')),
        ...(explode && { explode }),
    }));
}

/**
 * The value of each row a parameter is sent as. A list in the query repeats its name unless its
 * style says otherwise; where it does not, and in a header or a path, commas join it.
 */
function sentAs(
    node: Record<string, unknown>,
    place: InteropParameterPlace,
    schema: Record<string, unknown>,
): { texts: string[]; explode: boolean } {
    const value = valueOf(node, schema);
    const isForm = place === 'query' && (node['style'] ?? 'form') === 'form';

    if (![schema['type']].flat().includes('array') || (place === 'query' && !isForm)) {
        return { texts: [exampleText(value)], explode: false };
    }

    const explode = isForm && node['explode'] !== false;

    if (!Array.isArray(value)) {
        return { texts: [exampleText(value)], explode };
    }

    const items = value.map(exampleText);

    return { texts: explode && items.length > 0 ? items : [items.join(',')], explode };
}

function nonEmpty(text: string | undefined): string | undefined {
    return text === '' ? undefined : text;
}

/** The value a parameter starts with, the most specific the document gives first. */
function valueOf(node: Record<string, unknown>, schema: Record<string, unknown>): unknown {
    const named = Object.values(recordAt(node, 'examples')).map(
        (example) => asRecord(example)['value'],
    );

    return [node['example'], named[0], schema['default'], schema['example']].find(
        (value) => value !== undefined,
    );
}

function placeOf(value: unknown): InteropParameterPlace | undefined {
    return INTEROP_PARAMETER_PLACES.find((place) => place === value);
}
