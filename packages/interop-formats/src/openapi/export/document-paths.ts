import {
    type InteropDocument,
    type InteropHttpOperation,
    type InteropOperation,
    type InteropParameter,
    type InteropParameterPlace,
    type InteropRequestBody,
    parsedSchema,
} from '@mandor/interop-core';
import { decodedEscapes, readQueryText } from '@mandor/schema';

import { HTTP_METHODS } from '../http-methods.js';
import { responsesOf } from './document-responses.js';
import { serversOfDocument } from './document-servers.js';
import { exampleValue, typedExample } from './example-value.js';
import { asWritten, type Hoisted } from './schema-components.js';

/**
 * The operations as the paths of the document, grouped under the route each one travels, in the
 * order the operations arrive. The route item speaks what the channel said of it; an operation
 * the document cannot name — a method it does not list, a pair already taken — does not come
 * out: the outline of the export says so, by the same two tests.
 */
export function pathsOfDocument(
    ir: InteropDocument,
    hoisted: Hoisted = asWritten,
): Record<string, Record<string, unknown>> {
    const paths: Record<string, Record<string, unknown>> = {};
    const taken = new Map<string, Set<string>>();
    const named = new Set<unknown>();

    for (const operation of ir.operations) {
        const http = operation.http;

        if (http === undefined) {
            continue;
        }

        const method = http.method.toLowerCase();
        const used = taken.get(http.path) ?? new Set<string>();

        if (!HTTP_METHODS.includes(method) || used.has(method)) {
            continue;
        }

        used.add(method);
        taken.set(http.path, used);

        const item = (paths[http.path] ??= itemOf(ir, http.path));

        item[method] = namedOnce(operationOf(operation, http, hoisted), named);
    }

    return paths;
}

/**
 * A document names each operation once: of two that carry one `operationId`, as a request copied
 * from an imported one does, the first keeps it.
 */
function namedOnce(operation: Record<string, unknown>, named: Set<unknown>) {
    const { operationId, ...rest } = operation;
    const repeated = named.has(operationId);

    named.add(operationId);

    return repeated ? rest : operation;
}

/** What the route says of itself, besides the operations that travel it. */
function itemOf(ir: InteropDocument, path: string): Record<string, unknown> {
    const channel = ir.channels.find((candidate) => candidate.address === path);

    return channel?.description === undefined ? {} : { description: channel.description };
}

/** The operation as the document writes it: the loose keys first, the known ones over them. */
function operationOf(
    operation: InteropOperation,
    http: InteropHttpOperation,
    hoisted: Hoisted,
): Record<string, unknown> {
    const responses = responsesOf(http.responses, hoisted);

    return {
        ...operation.extras,
        ...(http.summary === undefined ? {} : { summary: http.summary }),
        ...(http.description === undefined ? {} : { description: http.description }),
        ...(http.tags.length === 0 ? {} : { tags: [...http.tags] }),
        ...(http.parameters.length === 0
            ? {}
            : { parameters: http.parameters.map((each) => parameterOf(each, hoisted)) }),
        ...(http.requestBody === undefined
            ? {}
            : { requestBody: requestBodyOf(http.requestBody, hoisted) }),
        ...(responses === undefined ? {} : { responses }),
        ...(http.security === null
            ? {}
            : { security: http.security.map((name) => ({ [name]: [] })) }),
        ...(http.servers === undefined ? {} : { servers: serversOfDocument(http.servers) }),
    };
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

/** The body as the content of one media type: the schema it promises, and the example it sends. */
function requestBodyOf(body: InteropRequestBody, hoisted: Hoisted): Record<string, unknown> {
    const schema = parsedSchema(body.schema);

    return {
        content: {
            [body.contentType]: bodyMediaTypeOf(
                schema === undefined ? undefined : hoisted(schema),
                body.value,
                body.contentType,
            ),
        },
    };
}

/**
 * One media type: its schema, and the example it shows. The schema leaves even when it says
 * nothing — an empty schema is the one word for "any value the API accepts", and the readers
 * of the document ask for the key to be there.
 */
function bodyMediaTypeOf(
    schema: Record<string, unknown> | undefined,
    value: string,
    contentType: string,
): Record<string, unknown> {
    return { schema: schema ?? {}, example: exampleValue(value, contentType) };
}
