import type { HttpSend, RequestFormField, SendableBody } from '@mandor/schema';

import { chooseByKey, type KeyHandlers } from '../choose/choose-by-key.js';
import { exactJsonText } from '../format/exact-json-text.js';
import { exactParse } from '../format/exact-parse.js';
import type { InteropRequestBody } from '../ir/interop-document.js';
import { formSchemaOf, formValueOf } from './form-body.js';
import { sentContentType } from './sent-content-type.js';
import { isJsonOnlyOnceResolved } from './text-until-resolved.js';

/**
 * What a body type says of itself: its content type and sample, whether the schema of the request
 * travels with it, and the one it has when the request writes none.
 */
type Sample = {
    contentType: string;
    value: string;
    withSchema?: true;
    fallback?: string | undefined;
    partTypes?: Record<string, string> | undefined;
};

/** How each body type speaks, one handler per type: a type added to the schema must add its row. */
const BODIES: KeyHandlers<'type', SendableBody, Sample | undefined> = {
    none: () => undefined,
    json: (body) => ({
        contentType: 'application/json',
        value: jsonOf(body.content),
        withSchema: true,
    }),
    text: (body) => ({ contentType: 'text/plain', value: body.content }),
    xml: (body) => ({ contentType: 'application/xml', value: body.content }),
    urlencoded: (body) => formSample('application/x-www-form-urlencoded', body.fields),
    form: (body) => ({
        ...formSample('multipart/form-data', body.fields),
        partTypes: partTypesOf(body.fields),
    }),
    // What the file holds is not here to speak: the document names the kind, and no content.
    binary: () => ({ contentType: 'application/octet-stream', value: '' }),
    graphql: (body) => ({ contentType: 'application/json', value: graphQlOf(body) }),
    // A gRPC call is not a body of HTTP: a document of the workspace has no sample of it.
    grpc: () => undefined,

};

/**
 * What the body of a request says, as the content of the document speaks it: the content type it
 * is sent under, the sample as text, and the schema the body promises when the document gave
 * one. A body the request sends is required, unless its document said it may be left out.
 */
export function requestBodyOf(request: HttpSend): InteropRequestBody | undefined {
    const { body } = request;
    const sample = chooseByKey(BODIES, body.type, body);

    if (sample === undefined) {
        return undefined;
    }

    const schema =
        sample.withSchema === true ? (schemaOf(request.bodySchema) ?? sample.fallback) : undefined;

    return {
        contentType: sentContentType(request, sample.contentType),
        value: sample.value,
        schema,
        required: request.bodyRequired ?? true,
        ...(sample.partTypes === undefined ? {} : { partTypes: sample.partTypes }),
    };
}

/**
 * A body written as JSON keeps its shape: what parses, pretty; what does not, as written —
 * the same text the read turns into an example, so the way out and the way in agree.
 */
function jsonOf(content: string): string {
    try {
        const parsed = exactParse(content);

        return typeof parsed === 'string' ? content : exactJsonText(parsed, '  ');
    } catch {
        return content;
    }
}

/** The type of each name that declares one, the first of its rows that does; none, nothing. */
function partTypesOf(fields: readonly RequestFormField[]): Record<string, string> | undefined {
    const typed = fields.flatMap(({ key, contentType }) =>
        key === '' || contentType === undefined || contentType === ''
            ? []
            : [[key, contentType] as const],
    );

    return typed.length === 0 ? undefined : Object.fromEntries(typed.reverse());
}

function formSample(contentType: string, fields: Parameters<typeof formValueOf>[0]): Sample {
    return {
        contentType,
        value: formValueOf(fields),
        withSchema: true,
        fallback: formSchemaOf(fields),
    };
}

function graphQlOf(body: Extract<SendableBody, { type: 'graphql' }>): string {
    const said = {
        query: body.query,
        variables: parsedOrEmpty(body.variables),
        ...(body.operationName === undefined ? {} : { operationName: body.operationName }),
    };

    return exactJsonText(said, '  ');
}

/** What parses; the text itself when only its `{{name}}` keep it from parsing, else nothing. */
function parsedOrEmpty(text: string): unknown {
    try {
        return exactParse(text);
    } catch {
        return isJsonOnlyOnceResolved(text) ? text : {};
    }
}

/** The schema travels only when it is JSON: anything else the writer could not read back. */
function schemaOf(schema: string | undefined): string | undefined {
    if (schema === undefined || schema === '') {
        return undefined;
    }

    try {
        JSON.parse(schema);

        return schema;
    } catch {
        return undefined;
    }
}
