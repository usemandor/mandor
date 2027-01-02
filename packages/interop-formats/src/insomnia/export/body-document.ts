import {
    chooseByKey,
    describedRowsOf,
    optionalField,
    exactJsonOf,
    exactJsonText,
    type FormatDocument,
    type KeyHandlers,
} from '@mandor/interop-core';
import type { RequestFormField, SendableBody } from '@mandor/schema';

function textBody(mimeType: string): (body: { content: string }) => FormatDocument {
    return (body) => ({ mimeType, text: body.content });
}

/**
 * The variables of a GraphQL body are JSON text; Insomnia keeps them as the object they are.
 * What is not JSON stays the text it is, so it comes back as it was written, and none is none.
 */
function variablesOf(text: string): { variables?: unknown } {
    if (text.trim() === '') {
        return {};
    }

    const variables = exactJsonOf(text);

    return { variables: variables === undefined ? text : variables };
}

/** A request that sends no body, or keeps it somewhere else. */
function noBody(): undefined {
    return undefined;
}

/** What a field of a form says of its value: a text is written as is, a file by the path it names. */
const FIELD_VALUES = {
    text: ({ value, contentType }: RequestFormField) => ({
        value,
        ...optionalField('multiline', contentType ?? ''),
    }),
    file: ({ value }: RequestFormField) => ({ value: '', type: 'file', fileName: value }),
};

/** One handler per body type: a type added to the schema must add its row here. */
const BODIES: KeyHandlers<'type', SendableBody, FormatDocument | undefined> = {
    none: noBody,
    json: textBody('application/json'),
    text: textBody('text/plain'),
    xml: textBody('application/xml'),
    urlencoded: (body) => ({
        mimeType: 'application/x-www-form-urlencoded',
        params: describedRowsOf(body.fields),
    }),
    form: (body) => ({
        mimeType: 'multipart/form-data',
        params: body.fields
            .filter((field) => field.key !== '')
            .map((field) => ({
                name: field.key,
                ...FIELD_VALUES[field.kind](field),
                ...(field.description === undefined || field.description === ''
                    ? {}
                    : { description: field.description }),
                ...(field.enabled ? {} : { disabled: true }),
            })),
    }),
    binary: (body) => ({ mimeType: 'application/octet-stream', fileName: body.file }),
    // A call is no body to Insomnia: its request says the method and its message apart.
    grpc: noBody,
    graphql: (body) => ({
        mimeType: 'application/graphql',
        text: exactJsonText({
            query: body.query,
            ...variablesOf(body.variables),
            ...(body.operationName === undefined ? {} : { operationName: body.operationName }),
        }),
    }),
};

/** The `body` of a request of Insomnia, or nothing when the request sends none. */
export function bodyDocumentOf(body: SendableBody): FormatDocument | undefined {
    return chooseByKey(BODIES, body.type, body);
}
