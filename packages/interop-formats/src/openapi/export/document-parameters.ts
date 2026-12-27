import {
    type InteropParameter,
    type InteropParameterPlace,
    parsedSchema,
} from '@mandor/interop-core';
import { decodedEscapes, readQueryText } from '@mandor/schema';

import { typedExample } from './example-value.js';
import type { Hoisted } from './schema-components.js';

/** The headers OpenAPI says with its body, its responses and its security, never as a parameter. */
const NOT_PARAMETERS = new Set(['content-type', 'accept', 'authorization']);

/** The parameters of an operation as the document writes them. */
export function parametersOfDocument(
    parameters: readonly InteropParameter[],
    path: string,
    hoisted: Hoisted,
): Record<string, unknown>[] {
    return declaredFor(parameters, path).map((parameter) => parameterOf(parameter, hoisted));
}

/**
 * What the document declares: no header it says elsewhere, and of the path, each name it holds
 * once and no other, whether or not the request has a row for it.
 */
function declaredFor(parameters: readonly InteropParameter[], path: string): InteropParameter[] {
    const names = new Set(Array.from(path.matchAll(/\{([^{}]+)\}/gu), ([, name]) => String(name)));
    const said = parameters.filter(({ name, in: place }) =>
        place === 'path'
            ? names.has(name)
            : place !== 'header' || !NOT_PARAMETERS.has(name.toLowerCase()),
    );
    const rowed = new Map(
        said.filter((each) => each.in === 'path').map((each) => [each.name, each]),
    );
    const missing = [...names].filter((name) => !rowed.has(name));

    return [
        ...said.filter((each) => each.in !== 'path' || rowed.get(each.name) === each),
        ...missing.map(asText),
    ];
}

/** A name of the path no row gives a value to: a text. */
function asText(name: string): InteropParameter {
    return { name, in: 'path', required: true, value: '', schema: '{"type":"string"}' };
}

/** A row of the url is written as it is sent; the document says the value the server reads. */
const DOCUMENT_TEXT: Readonly<Partial<Record<InteropParameterPlace, (text: string) => string>>> = {
    query: readQueryText,
    path: decodedEscapes,
};

/** The parameter as the document writes it: required when it says so, the example when the read would not find it again. */
function parameterOf(parameter: InteropParameter, hoisted: Hoisted): Record<string, unknown> {
    const schema = parsedSchema(parameter.schema);
    const value = DOCUMENT_TEXT[parameter.in]?.(parameter.value) ?? parameter.value;
    const example =
        value !== '' || carriesDefault(schema) ? typedExample(value, schema) : undefined;

    return {
        name: parameter.name,
        in: parameter.in,
        ...(parameter.required ? { required: true } : {}),
        ...(parameter.description === undefined ? {} : { description: parameter.description }),
        schema: schema === undefined ? {} : hoisted(schema),
        ...(example === undefined ? {} : { example }),
    };
}

/** A parameter without an example falls to the default the schema names, or to its own example. */
function carriesDefault(schema: Record<string, unknown> | undefined): boolean {
    return (
        schema !== undefined && (schema['default'] !== undefined || schema['example'] !== undefined)
    );
}
