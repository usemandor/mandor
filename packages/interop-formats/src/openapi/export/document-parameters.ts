import {
    asRecord,
    type Hoisted,
    type InteropParameter,
    type InteropParameterPlace,
    parsedSchema,
    writableArgument,
} from '@mandor/interop-core';
import { decodedEscapes, readQueryText } from '@mandor/schema';

import { followed } from '../document/followed.js';

import { readSchema, typedExample } from './example-value.js';
import { listOfRows, type ParameterList, type Rows, sameNamed } from './parameter-lists.js';

/** The headers OpenAPI says with its body, its responses and its security, never as a parameter. */
const NOT_PARAMETERS = new Set(['content-type', 'accept', 'authorization']);

/** A row of the url is written as it is sent; the document says the value the server reads. */
const DOCUMENT_TEXT: Readonly<Partial<Record<InteropParameterPlace, (text: string) => string>>> = {
    query: readQueryText,
    path: decodedEscapes,
};

/** Which parameters of each place the document declares, by their name and those of the path. */
const DECLARED: Readonly<
    Record<InteropParameterPlace, (name: string, inPath: ReadonlySet<string>) => boolean>
> = {
    path: (name, inPath) => inPath.has(name),
    header: (name) => !NOT_PARAMETERS.has(name.toLowerCase()),
    query: () => true,
    cookie: () => true,
};

/** How the place of a list says whether it repeats its name; the others always join it. */
const REPEATING: Readonly<Partial<Record<InteropParameterPlace, (explode: boolean) => object>>> = {
    query: (explode) => ({ style: 'form', explode }),
};

/** The parameters of an operation as the document writes them, one for each name in a place. */
export function parametersOfDocument(
    parameters: readonly InteropParameter[],
    path: string,
    hoisted: Hoisted,
): Record<string, unknown>[] {
    return sameNamed(declaredFor(parameters, path)).map((rows) => {
        const list = listOfRows(rows, hoisted);

        return list === undefined
            ? parameterOf(rows[0], hoisted)
            : listParameterOf(rows, list, hoisted);
    });
}

/**
 * What the document declares: no header it says elsewhere, and of the path, each name it holds
 * once and no other, whether or not the request has a row for it.
 */
function declaredFor(parameters: readonly InteropParameter[], path: string): InteropParameter[] {
    const names = new Set(Array.from(path.matchAll(/\{([^{}]+)\}/gu), ([, name]) => String(name)));
    const said = parameters.filter(({ name, in: place }) => DECLARED[place](name, names));
    const rowed = new Set(said.filter((each) => each.in === 'path').map((each) => each.name));
    const missing = [...names].filter((name) => !rowed.has(name));

    return [...said, ...missing.map(asText)];
}

/** A name of the path no row gives a value to. */
function asText(name: string): InteropParameter {
    return { name, in: 'path', required: true, value: '' };
}

/** The schema of a parameter that names none: a piece of the path is a text, the rest say nothing. */
const UNSAID_SCHEMA: Partial<Record<InteropParameter['in'], Record<string, unknown>>> = {
    path: { type: 'string' },
};

/** What a parameter says of itself before its schema. */
function headOf(rows: Rows): Record<string, unknown> {
    const description = rows.find((row) => row.description !== undefined)?.description;

    return {
        name: rows[0].name,
        in: rows[0].in,
        ...(rows.some((row) => row.required) ? { required: true } : {}),
        ...(description === undefined ? {} : { description }),
    };
}

/** A list, which the query says whether it repeats its name for; a header always joins it. */
function listParameterOf(
    rows: Rows,
    { schema, values, explode }: ParameterList,
    hoisted: Hoisted,
): Record<string, unknown> {
    const place = rows[0].in;
    const promised = hoisted.opened(schema);
    const items = followed(asRecord(promised['items']), promised);
    const read = DOCUMENT_TEXT[place];
    const typed = values.map((value) => typedExample(read?.(value) ?? value, items));
    const example = values.some((value) => value !== '')
        ? writableArgument(typed, promised)
        : undefined;

    return {
        ...headOf(rows),
        ...REPEATING[place]?.(explode),
        schema: hoisted(schema),
        ...(example === undefined ? {} : { example }),
    };
}

/** The parameter as the document writes it: required when it says so, the example when the read would not find it again. */
function parameterOf(parameter: InteropParameter, hoisted: Hoisted): Record<string, unknown> {
    const schema = parsedSchema(parameter.schema);
    const promised = readSchema(parameter.schema, hoisted);
    const value = DOCUMENT_TEXT[parameter.in]?.(parameter.value) ?? parameter.value;
    const example =
        value !== '' || carriesDefault(promised)
            ? writableArgument(typedExample(value, promised), promised)
            : undefined;

    return {
        ...headOf([parameter]),
        schema: schema === undefined ? (UNSAID_SCHEMA[parameter.in] ?? {}) : hoisted(schema),
        ...(example === undefined ? {} : { example }),
    };
}

/** A parameter without an example falls to the default the schema names, or to its own example. */
function carriesDefault(schema: Record<string, unknown> | undefined): boolean {
    return (
        schema !== undefined && (schema['default'] !== undefined || schema['example'] !== undefined)
    );
}
