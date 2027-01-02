import {
    chooseByKey,
    optionalField,
    type FormatDocument,
    type KeyHandlers,
} from '@mandor/interop-core';
import type { SendableBody, RequestLine } from '@mandor/schema';

/** What a row says beyond its key and value: that it is switched off, and what it is for. */
export function rowMarksOf(line: RequestLine): FormatDocument {
    return {
        ...(line.enabled ? {} : { disabled: true }),
        ...(line.description === undefined ? {} : { description: line.description }),
    };
}

/** The rows of a table of the request: a row half typed is not a row, and one switched off stays. */
export function rowsOf(lines: readonly RequestLine[]): FormatDocument[] {
    return lines
        .filter((line) => line.key !== '')
        .map((line) => ({ key: line.key, value: line.value, ...rowMarksOf(line) }));
}

function rawBody(language: string): (body: { content: string }) => FormatDocument {
    return (body) => ({ mode: 'raw', raw: body.content, options: { raw: { language } } });
}

/** A request that sends no body, or one Postman has no place for. */
function noBody(): undefined {
    return undefined;
}

/** Where Postman keeps what a field of a form holds: a text in `value`, a file in `src`. */
const VALUE_KEYS = { text: 'value', file: 'src' } as const;

/** One handler per body type: a type added to the schema must add its row here. */
const BODIES: KeyHandlers<'type', SendableBody, FormatDocument | undefined> = {
    none: noBody,
    json: rawBody('json'),
    text: rawBody('text'),
    xml: rawBody('xml'),
    urlencoded: (body) => ({ mode: 'urlencoded', urlencoded: rowsOf(body.fields) }),
    form: (body) => ({
        mode: 'formdata',
        formdata: body.fields
            .filter((field) => field.key !== '')
            .map((field) => ({
                key: field.key,
                type: field.kind,
                [VALUE_KEYS[field.kind]]: field.value,
                ...optionalField('contentType', field.contentType ?? ''),
                ...rowMarksOf(field),
            })),
    }),
    binary: (body) => ({ mode: 'file', file: { src: body.file } }),
    graphql: (body) => ({
        mode: 'graphql',
        graphql: { query: body.query, variables: body.variables },
    }),
    // A gRPC request never reaches a v2.1 collection, which has no place for one.
    grpc: noBody,
};

/** The `body` of a request of Postman, or nothing when the request sends none. */
export function bodyDocumentOf(body: SendableBody): FormatDocument | undefined {
    return chooseByKey(BODIES, body.type, body);
}
