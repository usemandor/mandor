import {
    asWritten,
    type Hoisted,
    type InteropDocument,
    type InteropHttpOperation,
    type InteropOperation,
    type InteropRequestBody,
    givenNameOf,
    NAME_BESIDE,
    parsedSchema,
    standardExtras,
    writableExample,
} from '@mandor/interop-core';

import { nameBeside } from '../document/operation-name.js';
import { HTTP_METHODS } from '../http-methods.js';
import { parametersOfDocument } from './document-parameters.js';
import { responsesOf } from './document-responses.js';
import { serversOfDocument } from './document-servers.js';
import { bodyExample, readSchema } from './example-value.js';
import { operationIds } from './operation-ids.js';

/**
 * The operations as the paths of the document, grouped under the route each one travels, in the
 * order the operations arrive. The route item speaks what the channel said of it; an operation
 * the document cannot name — a method it does not list, a pair already taken — does not come
 * out: the outline of the export says so, by the same two tests.
 */
export function pathsOfDocument(
    ir: InteropDocument,
    hoisted: Hoisted = asWritten,
    givenNames?: readonly string[],
): Record<string, Record<string, unknown>> {
    const paths: Record<string, Record<string, unknown>> = {};
    const taken = new Map<string, Set<string>>();
    const idOf = operationIds(ir.operations);
    const shared = sharedNames(ir.operations);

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

        const written = {
            ...operationOf(operation, http, { hoisted, givenNames }),
            operationId: idOf(operation.extras, method, http.path),
        };
        const where = { method: method.toUpperCase(), path: http.path };

        item[method] = { ...written, ...besideOf(operation, written, where, shared) };
    }

    return paths;
}

/** The name of the item of one operation, where an import would not read it off what is written. */
function besideOf(
    operation: InteropOperation,
    written: Record<string, unknown>,
    where: { method: string; path: string },
    shared: ReadonlySet<string>,
): Record<string, string> {
    const name = givenNameOf(operation);

    return nameBeside({ name, isShared: shared.has(name) }, written, where);
}

/**
 * The names more than one operation of the document was given. A method holds one operation per
 * path, the first: a twin that does not come out shares its name with nobody.
 */
function sharedNames(operations: readonly InteropOperation[]): Set<string> {
    const routed = new Map(
        operations
            .toReversed()
            .map((each) => [JSON.stringify([each.http?.method, each.http?.path]), each]),
    );
    const given = Map.groupBy(routed.values(), givenNameOf);

    return new Set([...given].flatMap(([name, bearers]) => (bearers.length > 1 ? [name] : [])));
}

/** What the route says of itself, besides the operations that travel it. */
function itemOf(ir: InteropDocument, path: string): Record<string, unknown> {
    const channel = ir.channels.find((candidate) => candidate.address === path);

    return channel?.description === undefined ? {} : { description: channel.description };
}

/** What the operations of one document are written with. */
type Writing = { hoisted: Hoisted; givenNames: readonly string[] | undefined };

/** The operation as the document writes it: the loose keys first, the known ones over them. */
function operationOf(
    operation: InteropOperation,
    http: InteropHttpOperation,
    { hoisted, givenNames }: Writing,
): Record<string, unknown> {
    const parameters = parametersOfDocument(http.parameters, http.path, hoisted);
    const responses = responsesOf(http.responses, hoisted, givenNames);

    return {
        ...looseOf(operation.extras),
        ...(http.summary === undefined ? {} : { summary: http.summary }),
        ...(http.description === undefined ? {} : { description: http.description }),
        ...(http.tags.length === 0 ? {} : { tags: [...http.tags] }),
        ...(parameters.length === 0 ? {} : { parameters }),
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

/** What OpenAPI lists on an operation and no field of ours holds: an import keeps them loose. */
const LOOSE_KEYS = new Set(['callbacks', 'deprecated', 'externalDocs', 'operationId']);

/** The loose keys but the name beside: that one is written only where an import needs it. */
function looseOf(extras: Record<string, unknown>): Record<string, unknown> {
    const loose = Object.entries(standardExtras(extras, LOOSE_KEYS));

    return Object.fromEntries(loose.filter(([key]) => key !== NAME_BESIDE));
}

/** The body as the content of one media type: the schema it promises, and the example it sends. */
function requestBodyOf(body: InteropRequestBody, hoisted: Hoisted): Record<string, unknown> {
    const schema = parsedSchema(body.schema);
    const read = readSchema(body.schema, hoisted);

    return {
        ...(body.required ? { required: true } : {}),
        content: {
            [body.contentType]: {
                ...bodyMediaTypeOf(
                    schema === undefined ? undefined : hoisted(schema),
                    writableExample(bodyExample(body, read), read),
                ),
                ...encodingOf(body.partTypes),
            },
        },
    };
}

/** How each part of a multipart body is encoded: the type it declares. */
function encodingOf(partTypes: Record<string, string> | undefined): Record<string, unknown> {
    if (partTypes === undefined) {
        return {};
    }

    const parts = Object.entries(partTypes).map(([name, contentType]) => [name, { contentType }]);

    return { encoding: Object.fromEntries(parts) };
}

/**
 * One media type: its schema, and the example it shows. The schema leaves even when it says
 * nothing — an empty schema is the one word for "any value the API accepts", and the readers
 * of the document ask for the key to be there.
 */
function bodyMediaTypeOf(
    schema: Record<string, unknown> | undefined,
    value: unknown,
): Record<string, unknown> {
    return { schema: schema ?? {}, ...(value !== undefined && { example: value }) };
}
