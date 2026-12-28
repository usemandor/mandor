import {
    asRecord,
    type ComponentModels,
    listAt,
    recordAt,
    textAt,
    followedSchemaText,
    INTEROP_PARAMETER_PLACES,
    type InteropParameter,
    type InteropParameterPlace,
} from '@mandor/interop-core';
import { literalEscapes, literalQueryText } from '@mandor/schema';

import { followed } from '../document/followed.js';
import { sentValues } from './parameter-serialization.js';
import { contentOf } from './parameter-value.js';

/** A path item and one of its operations as the document wrote them, and how they call models. */
export type WrittenParameters = {
    item: Record<string, unknown>;
    operation: Record<string, unknown>;
    calling: ComponentModels['calling'];
};

const NOTHING_WRITTEN: WrittenParameters = { item: {}, operation: {}, calling: () => undefined };

/**
 * The parameters of an operation: those of its path item and its own, and when both name the
 * same one — same name, same place — the operation's wins. The order is the order they were
 * first written.
 */
export function parametersOf(
    item: Record<string, unknown>,
    operation: Record<string, unknown>,
    declared: Record<string, unknown> = {},
    written: WrittenParameters = NOTHING_WRITTEN,
): InteropParameter[] {
    const merged = new Map<string, InteropParameter[]>();
    const schemas = writtenSchemas(written, declared);

    for (const raw of [...listAt(item, 'parameters'), ...listAt(operation, 'parameters')]) {
        const node = asRecord(raw);
        const said = schemas.get(keyOf(node));
        const rows = parameterRowsOf(node, (schema, path) => {
            const calling = written.calling(at(said, path, declared));

            return calling ?? followedSchemaText(schema, declared);
        });
        const [first] = rows;

        if (first !== undefined) {
            merged.set(keyOf(node), rows);
        }
    }

    return [...merged.values()].flat();
}

/** A parameter is told from the others by its name and its place. */
function keyOf(node: Record<string, unknown>): string {
    return `${String(node['in'])}:${String(node['name'])}`;
}

/** The schema of each parameter as written, its own over the one of its path item. */
function writtenSchemas(
    { item, operation }: WrittenParameters,
    declared: Record<string, unknown>,
): Map<string, unknown> {
    const nodes = [...listAt(item, 'parameters'), ...listAt(operation, 'parameters')].map((raw) =>
        followed(asRecord(raw), declared),
    );

    return new Map(
        nodes.map((node) => [keyOf(node), contentOf(node)?.schema ?? node['schema']] as const),
    );
}

/** The schema of a property the path leads to, through whatever the schemas on the way call. */
function at(schema: unknown, path: readonly string[], declared: Record<string, unknown>): unknown {
    return path.reduce<unknown>((node, key) => {
        const properties = recordAt(followed(asRecord(node), declared), 'properties');

        return properties[key];
    }, schema);
}

/** The text of the schema of a row, from the one its value answers to and where that sits. */
type RowSchema = (schema: Record<string, unknown>, path: readonly string[]) => string | undefined;

/** A value of the url is literal in the document; its row is written so that it is sent so. */
const ROW_TEXT: Readonly<Partial<Record<InteropParameterPlace, (text: string) => string>>> = {
    query: literalQueryText,
    path: literalEscapes,
};

/** One parameter of the document as the rows that send it: a list or an object takes several. */
function parameterRowsOf(node: Record<string, unknown>, schemaText: RowSchema): InteropParameter[] {
    const written = textAt(node, 'name');
    const place = placeOf(node['in']);

    if (written === undefined || place === undefined) {
        return [];
    }

    const { values, explode } = sentValues(node, place);

    return values.map(({ name, text, schema, path }) => ({
        // Only the query names keys: one is written for the url as its values are.
        name: name === written ? name : literalQueryText(name),
        in: place,
        // A path parameter is never optional, whatever the document says: the path breaks without it.
        required: place === 'path' || node['required'] === true,
        value: ROW_TEXT[place]?.(text) ?? text,
        schema: schemaText(schema, path),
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
