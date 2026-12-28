import {
    asRecord,
    recordAt,
    exactJsonOf,
    exactJsonText,
    type InteropParameterPlace,
    isRecord,
} from '@mandor/interop-core';

/** What of a parameter decides which value it takes. */
export type Asked = {
    place: InteropParameterPlace;
    style: string;
    explode: boolean;
    schema: Record<string, unknown>;
};

/** A schema described by a media type: the value goes out as the compact text of that type. */
export function contentOf(node: Record<string, unknown>) {
    const media = Object.values(recordAt(node, 'content'))[0];

    if (media === undefined || node['schema'] !== undefined) {
        return undefined;
    }

    const record = asRecord(media);
    const schema = recordAt(record, 'schema');

    return { schema, value: givenValue(record, schema) };
}

/** The value a parameter or a media type gives, the most specific the document says first. */
function givenValue(node: Record<string, unknown>, schema: Record<string, unknown>): unknown {
    const named = Object.values(recordAt(node, 'examples')).map(
        (example) => asRecord(example)['value'],
    );

    return [node['example'], named[0], schema['default'], schema['example']].find(
        (value) => value !== undefined,
    );
}

/** The value a parameter with a schema is sent with: what the document gives, or what it takes. */
export function valueOf(node: Record<string, unknown>, asked: Asked): unknown {
    const { place, schema } = asked;
    const given = givenValue(node, schema) ?? requiredChoice(node, place, schema);

    return given === undefined ? keysOf(asked) : parsedValue(given, schema);
}

/** A parameter the url breaks without, with nothing to fill it, takes the first value allowed. */
export function requiredChoice(
    node: Record<string, unknown>,
    place: InteropParameterPlace,
    schema: Record<string, unknown>,
): unknown {
    if (place !== 'path' && node['required'] !== true) {
        return undefined;
    }

    if (declares(schema, 'array')) {
        const [first] = enumOf(recordAt(schema, 'items'));

        return first === undefined ? undefined : [first];
    }

    return enumOf(schema)[0];
}

function enumOf(schema: Record<string, unknown>): unknown[] {
    return Array.isArray(schema['enum']) ? schema['enum'] : [];
}

/** An object of the query nothing fills is still sent by its keys, each with what it says. */
function keysOf({ place, style, explode, schema }: Asked): unknown {
    const properties = Object.entries(recordAt(schema, 'properties'));
    const byKey = style === 'deepObject' || (style === 'form' && explode);

    if (place !== 'query' || !byKey || properties.length === 0) {
        return undefined;
    }

    return Object.fromEntries(
        properties.map(([key, property]) => {
            const record = asRecord(property);

            return [key, givenValue(record, record) ?? ''];
        }),
    );
}

/** A list or an object written as its JSON text is read as what it says. */
function parsedValue(value: unknown, schema: Record<string, unknown>): unknown {
    if (typeof value !== 'string') {
        return value;
    }

    const parsed = exactJsonOf(value);

    if (declares(schema, 'object') && isRecord(parsed)) {
        return parsed;
    }

    return declares(schema, 'array') && Array.isArray(parsed) ? parsed : value;
}

export function declares(schema: Record<string, unknown>, type: string): boolean {
    return [schema['type']].flat().includes(type);
}

/** A value in a url or a header: a text as it is, anything else as compact JSON. */
export function textOf(value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }

    return value === undefined ? '' : exactJsonText(value);
}
