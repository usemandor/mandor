import { type InteropDocument, isRecord, type Schema, selfContained } from '@mandor/interop-core';

import { withSchemaPlaces } from '../document/schema-places.js';

type Read = Pick<InteropDocument, 'operations' | 'payloadSchemas'>;

/**
 * The messages with each schema readable on its own: a model still cited by its place in the
 * document, set aside from the parser, goes with the schema that cites it, once.
 */
export function selfContainedSchemas(
    { operations, payloadSchemas }: Read,
    declared: Record<string, unknown>,
): Read {
    const closed = (schema: Schema) => selfContained(schema, declared);

    return {
        payloadSchemas: Object.fromEntries(
            Object.entries(payloadSchemas).map(([name, payload]) => [
                name,
                { ...payload, text: closedText(payload.text, closed) },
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

function closedText(text: string, closed: (schema: Schema) => Schema): string {
    const schema: unknown = JSON.parse(text);

    return isRecord(schema) ? JSON.stringify(closed(schema), null, 2) : text;
}
