import { z } from 'zod';

import { GRAPHQL_REQUEST_ITEM_KIND } from './graphql-request-item-kind.js';
import { grpcFieldsOf } from './grpc-as-body.js';
import { GRPC_REQUEST_ITEM_KIND } from './grpc-request-item-kind.js';
import { REQUEST_ITEM_KIND } from './request-item-kind.js';
import { type SendableItem, sendableItemSchema } from './sendable-item.js';

type Fields = Readonly<Record<string, unknown>>;

/**
 * An item as it reads today: its kind, the flat fields its file keeps beside the envelope, and
 * whether reading it changed what the file says (whoever hashed the file hashes it again).
 */
export type CurrentItem = { kind: string; fields: Record<string, unknown>; converted: boolean };

type Operation = { query: string; variables: string; operationName?: string };

/** How a record that held the operation as its body holds it in its current form. */
type Holding = (operation: Operation, holder: Fields) => Record<string, unknown>;

/**
 * The keys a request read as another kind no longer has: it leaves by POST and sends its operation
 * or its call. A request of then kept no saved schema, so a key by that name was never one of a
 * GraphQL request.
 */
const DROPPED_BY_CONVERSION = ['method', 'body', 'schema'] as const;

/**
 * A body of type `graphql`, as releases before the GraphQL request wrote one in a request of HTTP
 * or in an example of it. A workspace file may still hold one: it is read and converted, never
 * written.
 */
export const oldGraphqlBodySchema = z
    .object({
        type: z.literal('graphql'),
        query: z.string().optional(),
        variables: z.string().optional(),
        operationName: z.string().optional(),
    })
    .meta({
        description:
            'Deprecated: the GraphQL body of releases before the request of kind graphql. Read and ' +
            'converted, never written: by POST its request becomes one of kind graphql, by any ' +
            'other method a request of HTTP with the JSON it sent.',
    });

function isRecord(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function textOf(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

/** The operation a body of type `graphql` holds; nothing for any other body. */
function operationOf(body: unknown): Operation | undefined {
    if (!isRecord(body) || body['type'] !== 'graphql') {
        return undefined;
    }

    const name = textOf(body['operationName']);

    return {
        query: textOf(body['query']),
        variables: textOf(body['variables']),
        ...(name === '' ? {} : { operationName: name }),
    };
}

function sentByPost(fields: Fields): boolean {
    const method = fields['method'];

    return typeof method === 'string' && method.toUpperCase() === 'POST';
}

/**
 * The JSON that carries the operation the way it was sent: query and name as JSON strings, the
 * variables as written, `{{var}}` included, since they resolve on the way out like any body.
 */
function jsonContentOf({ query, variables, operationName }: Operation): string {
    const members = [
        `"query": ${JSON.stringify(query)}`,
        ...(operationName === undefined
            ? []
            : [`"operationName": ${JSON.stringify(operationName)}`]),
        ...(variables.trim() === '' ? [] : [`"variables": ${variables.trim()}`]),
    ];

    return `{\n${members.map((member) => `    ${member}`).join(',\n')}\n}`;
}

/** The record without some keys: what a GraphQL request no longer holds. */
function without(record: Fields, ...keys: readonly string[]): Fields {
    return Object.fromEntries(Object.entries(record).filter(([each]) => !keys.includes(each)));
}

/** A GraphQL request keeps its operation in a key of its own, and has no body. */
function asGraphql(operation: Operation, holder: Fields): Record<string, unknown> {
    return { ...without(holder, 'body'), graphql: operation };
}

/** A request that stays HTTP keeps its operation as the JSON body it leaves as. */
function asJson(operation: Operation, holder: Fields): Record<string, unknown> {
    return { ...holder, body: { type: 'json', content: jsonContentOf(operation) } };
}

/** An example that changed the operation changes it the same way its request now holds it. */
function exampleIn(example: unknown, holding: Holding): unknown {
    if (!isRecord(example) || !isRecord(example['request'])) {
        return example;
    }

    const operation = operationOf(example['request']['body']);

    return operation === undefined
        ? example
        : { ...example, request: holding(operation, example['request']) };
}

function withExamples(fields: Record<string, unknown>, holding: Holding): Record<string, unknown> {
    const examples = fields['examples'];

    if (!Array.isArray(examples)) {
        return fields;
    }

    return { ...fields, examples: examples.map((example) => exampleIn(example, holding)) };
}

/** How a request of today holds the operation an example from before kept as the body it sent. */
const HOLDING_OF_KIND = new Map<string, Holding>([
    [REQUEST_ITEM_KIND, asJson],
    [GRAPHQL_REQUEST_ITEM_KIND, asGraphql],
]);

/** A request of today whose examples an older release wrote: each old operation as the request holds it now. */
function examplesAsToday(kind: string, fields: Fields): CurrentItem {
    const holding = HOLDING_OF_KIND.get(kind);
    const examples = fields['examples'];

    if (
        holding === undefined ||
        !Array.isArray(examples) ||
        examples.every((example) => exampleIn(example, holding) === example)
    ) {
        return { kind, fields: { ...fields }, converted: false };
    }

    return { kind, fields: withExamples({ ...fields }, holding), converted: true };
}

/** The operation of an old request of HTTP whose body was GraphQL, before it had a kind of its own. */
function oldOperationOf(kind: string, fields: Fields): Operation | undefined {
    return kind === REQUEST_ITEM_KIND ? operationOf(fields['body']) : undefined;
}

/**
 * The item as today reads it. A request of HTTP with a GraphQL body is how releases before the
 * GraphQL request wrote one: by POST it is a GraphQL request; by any other method it stays HTTP
 * with the JSON it sent as its body. An example of then in a request of today reads the same
 * way, as the request holds an operation now. Every other key stays as the file has it, and
 * anything else reads as it is. A request with a gRPC body, which is how other clients' files are
 * read, is the gRPC request it stands for. This is the one place that converts: the disk, the
 * imports and the session all read through here, and reading never writes.
 */
export function currentItemOf(kind: string, fields: Fields): CurrentItem {
    const operation = oldOperationOf(kind, fields);
    const call = kind === REQUEST_ITEM_KIND ? grpcFieldsOf(fields) : undefined;

    if (call !== undefined) {
        return { kind: GRPC_REQUEST_ITEM_KIND, fields: call, converted: true };
    }

    if (operation === undefined) {
        return examplesAsToday(kind, fields);
    }

    if (!sentByPost(fields)) {
        return { kind, fields: withExamples(asJson(operation, fields), asJson), converted: true };
    }

    return {
        kind: GRAPHQL_REQUEST_ITEM_KIND,
        fields: withExamples(asGraphql(operation, without(fields, 'method', 'schema')), asGraphql),
        converted: true,
    };
}

/** The kind an item reads as: an old request with a GraphQL body sent by POST is `graphql`. */
export function effectiveItemKind(kind: string, fields: Fields): string {
    return currentItemOf(kind, fields).kind;
}

/** The keys of the file the current form of the item drops: the first write takes them out. */
export function droppedKeysOf(kind: string, fields: Fields): readonly string[] {
    return effectiveItemKind(kind, fields) === kind ? [] : DROPPED_BY_CONVERSION;
}

/**
 * The item typed, read in its current form; `fields` are the flat fields, name included.
 * Nothing when its kind does not leave over HTTP or its fields do not read.
 */
export function sendableItemOf(kind: string, fields: Fields): SendableItem | undefined {
    const current = currentItemOf(kind, fields);
    const read = sendableItemSchema.safeParse({ ...current.fields, kind: current.kind });

    return read.success ? read.data : undefined;
}
