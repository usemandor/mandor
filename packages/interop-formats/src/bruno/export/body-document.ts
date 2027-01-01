import {
    chooseByKey,
    describedRowsOf,
    optionalField,
    type FormatDocument,
    type KeyHandlers,
} from '@mandor/interop-core';
import type { SendableBody } from '@mandor/schema';

/** What Bruno keeps a request as: an HTTP one, a GraphQL one with a query or a gRPC call. */
type BrunoRequestKind = 'http' | 'graphql' | 'grpc';

/** The body of a request and the kind of request it makes it; none when it sends no body. */
export type BodyDocument = { kind: BrunoRequestKind; body: FormatDocument | undefined };

function http(body: FormatDocument | undefined): BodyDocument {
    return { kind: 'http', body };
}

function raw(type: 'json' | 'text' | 'xml'): (body: { content: string }) => BodyDocument {
    return (body) => http({ type, data: body.content });
}

/** What a field of a form says of its value: a text as is, a file by the paths it names, or none. */
const FIELD_VALUES = {
    text: (value: string) => value,
    file: (value: string) => (value === '' ? [] : [value]),
};

/** One handler per body type: a type added to the schema must add its row here. */
const BODIES: KeyHandlers<'type', SendableBody, BodyDocument> = {
    none: () => http(undefined),
    json: raw('json'),
    text: raw('text'),
    xml: raw('xml'),
    urlencoded: (body) => http({ type: 'form-urlencoded', data: describedRowsOf(body.fields) }),
    form: (body) =>
        http({
            type: 'multipart-form',
            data: body.fields
                .filter((field) => field.key !== '')
                .map((field) => ({
                    name: field.key,
                    type: field.kind,
                    value: FIELD_VALUES[field.kind](field.value),
                    ...optionalField('contentType', field.contentType ?? ''),
                    ...optionalField('description', field.description ?? ''),
                    ...(field.enabled ? {} : { disabled: true }),
                })),
        }),
    binary: (body) =>
        http({
            type: 'file',
            data: [
                { filePath: body.file, contentType: 'application/octet-stream', selected: true },
            ],
        }),
    graphql: (body) => ({
        kind: 'graphql',
        body: { query: body.query, variables: body.variables },
    }),
    // Bruno names a method from the root, and keeps the message beside it.
    grpc: (body) => ({
        kind: 'grpc',
        body: {
            ...(body.method === '' ? {} : { method: `/${body.method}` }),
            message: body.message,
        },
    }),
};

/** The `body` of a request of Bruno, and what kind of request it makes it. */
export function bodyDocumentOf(body: SendableBody): BodyDocument {
    return chooseByKey(BODIES, body.type, body);
}
