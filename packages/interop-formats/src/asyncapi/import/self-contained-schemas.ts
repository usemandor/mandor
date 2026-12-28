import {
    type ComponentModels,
    type InteropDocument,
    type InteropPayloadSchema,
    isRecord,
    type Schema,
    selfContained,
} from '@mandor/interop-core';

import { withSchemaPlaces } from '../document/schema-places.js';

type Read = Pick<InteropDocument, 'operations' | 'payloadSchemas'>;

/** Where the references of the messages lead, and how a schema calls its models. */
type Calls = { declared: Schema; closed: ComponentModels['closed'] };

/**
 * The messages with each schema readable on its own: a model is called by its name, and another
 * one still cited by its place in the document, set aside from the parser, goes with the schema
 * that cites it, once.
 */
export function selfContainedSchemas(
    { operations, payloadSchemas }: Read,
    { declared, closed }: Calls,
): Read {
    return {
        payloadSchemas: Object.fromEntries(
            Object.entries(payloadSchemas).map(([name, payload]) => [
                name,
                closedPayload(payload, { declared, closed }),
            ]),
        ),
        operations: operations.map((operation) =>
            operation.message === undefined
                ? operation
                : {
                      ...operation,
                      message: {
                          ...operation.message,
                          extras: withSchemaPlaces(operation.message.extras, closed),
                      },
                  },
        ),
    };
}

/** A payload schema as its items keep it, and whole as its samples are drawn from it. */
function closedPayload(
    payload: InteropPayloadSchema,
    { declared, closed }: Calls,
): InteropPayloadSchema {
    const schema: unknown = JSON.parse(payload.text);

    if (!isRecord(schema)) {
        return payload;
    }

    const text = JSON.stringify(closed(schema), null, 2);
    const shape = JSON.stringify(selfContained(schema, declared), null, 2);

    return { ...payload, text, ...(shape !== text && { shape }) };
}
