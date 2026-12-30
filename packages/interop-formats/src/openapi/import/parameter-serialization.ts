import { recordAt, textAt, type InteropParameterPlace, isRecord } from '@mandor/interop-core';

import { COLLECTION_FORMAT } from '../document/collection-format.js';
import { contentOf, declares, requiredChoice, textOf, valueOf } from './parameter-value.js';
import { markedPathText } from './path-styles.js';

/**
 * One name and value as it goes out, with the schema that value answers to and the properties that
 * lead to it from the schema of its parameter.
 */
type SentValue = { name: string; text: string; schema: Record<string, unknown>; path: string[] };

export type Sent = { values: SentValue[]; explode: boolean };

/** How a parameter is written: its style, whether it repeats its name and what joins it. */
type Writing = {
    name: string;
    place: InteropParameterPlace;
    style: string;
    explode: boolean;
    joinedBy: string;
    schema: Record<string, unknown>;
};

/** The style each place takes when the document names none. */
const DEFAULT_STYLE: Readonly<Record<InteropParameterPlace, string>> = {
    query: 'form',
    cookie: 'form',
    path: 'simple',
    header: 'simple',
};

/** What joins the items of a style that does not use commas. */
const STYLE_DELIMITER: Readonly<Record<string, string>> = {
    spaceDelimited: ' ',
    pipeDelimited: '|',
};

/** The formats of a Swagger 2.0 list that the styles of OpenAPI lose. */
const COLLECTION_DELIMITER: Readonly<Record<string, string>> = {
    ssv: ' ',
    tsv: '\t',
    pipes: '|',
};

/** The values a parameter of the document is sent as: one, or one for each item or key. */
export function sentValues(node: Record<string, unknown>, place: InteropParameterPlace): Sent {
    const content = contentOf(node);

    if (content !== undefined) {
        const { schema } = content;
        const value = content.value ?? requiredChoice(node, place, schema);

        return one(String(node['name']), textOf(value), schema);
    }

    const writing = writingOf(node, place);
    const value = valueOf(node, writing);

    return writtenAs(value, writing);
}

function writingOf(node: Record<string, unknown>, place: InteropParameterPlace): Writing {
    const style = textAt(node, 'style') ?? DEFAULT_STYLE[place];
    const delimiter = COLLECTION_DELIMITER[textAt(node, COLLECTION_FORMAT) ?? ''];

    return {
        name: String(node['name']),
        place,
        style,
        explode: delimiter === undefined && explodes(node, style),
        joinedBy: delimiter ?? STYLE_DELIMITER[style] ?? ',',
        schema: recordAt(node, 'schema'),
    };
}

/** Only the form style repeats a name when the document does not say. */
function explodes(node: Record<string, unknown>, style: string): boolean {
    const said = node['explode'];

    return typeof said === 'boolean' ? said : style === 'form';
}

function writtenAs(value: unknown, writing: Writing): Sent {
    const marked = markedPathText(value, writing);

    if (marked !== undefined) {
        return one(writing.name, marked, writing.schema);
    }

    if (Array.isArray(value)) {
        return listAs(value, writing);
    }

    if (isRecord(value)) {
        return objectAs(value, writing);
    }

    const explode = repeats(writing) && declares(writing.schema, 'array');

    return one(writing.name, textOf(value), writing.schema, explode);
}

/** Only the query says a name more than once. */
function repeats({ place, explode }: Writing): boolean {
    return place === 'query' && explode;
}

function listAs(value: unknown[], writing: Writing): Sent {
    const { name, joinedBy, schema } = writing;
    const items = value.map(textOf);

    if (!repeats(writing) || items.length === 0) {
        return one(name, items.join(joinedBy), schema, repeats(writing));
    }

    return { values: items.map((text) => ({ name, text, schema, path: [] })), explode: true };
}

/** The rows an object takes where its style writes one for each key; none when it is joined. */
const ROWS_OF: Readonly<
    Record<string, (value: Record<string, unknown>, writing: Writing) => SentValue[] | undefined>
> = {
    // A style of the query alone: the validator refuses it anywhere else.
    deepObject: (value, writing) => deepValues(writing.name, value, writing.schema),
    form: (value, writing) => (repeats(writing) ? keyValues(value, writing.schema) : undefined),
};

function objectAs(value: Record<string, unknown>, writing: Writing): Sent {
    const { name, style, place, explode, joinedBy, schema } = writing;

    const rows = ROWS_OF[style]?.(value, writing);

    if (rows !== undefined) {
        return rowsOr(rows, writing);
    }

    const pairs = Object.entries(value).map(([key, item]) => [key, textOf(item)]);
    const keyed = explode && (place === 'path' || place === 'header');
    const texts = keyed ? pairs.map((pair) => pair.join('=')) : pairs.flat();

    return one(name, texts.join(joinedBy), schema);
}

function rowsOr(values: SentValue[], { name, schema }: Writing): Sent {
    return values.length === 0 ? one(name, '', schema) : { values, explode: true };
}

function keyValues(value: Record<string, unknown>, schema: Record<string, unknown>): SentValue[] {
    return Object.entries(value).flatMap(([key, item]) => {
        const property = recordAt(recordAt(schema, 'properties'), key);

        return [item]
            .flat()
            .map((each) => ({ name: key, text: textOf(each), schema: property, path: [key] }));
    });
}

function deepValues(
    prefix: string,
    value: Record<string, unknown>,
    schema: Record<string, unknown>,
    path: string[] = [],
): SentValue[] {
    return Object.entries(value).flatMap(([key, item]) => {
        const name = `${prefix}[${key}]`;
        const property = recordAt(recordAt(schema, 'properties'), key);

        if (isRecord(item)) {
            return deepValues(name, item, property, [...path, key]);
        }

        return [item]
            .flat()
            .map((each) => ({ name, text: textOf(each), schema: property, path: [...path, key] }));
    });
}

function one(name: string, text: string, schema: Record<string, unknown>, explode = false): Sent {
    return { values: [{ name, text, schema, path: [] }], explode };
}
