import { z } from 'zod';

import { GRPC_REQUEST_ITEM_KIND } from './grpc-request-item-kind.js';
import type { GrpcRequestItem } from './grpc-request-item.js';
import { grpcRequestItemFields } from './grpc-request-item-schema.js';
import { GRAPHQL_REQUEST_ITEM_KIND } from './graphql-request-item-kind.js';
import type { GraphqlRequestItem } from './graphql-request-item.js';
import { graphqlRequestItemFields } from './graphql-request-item-schema.js';
import { REQUEST_ITEM_KIND } from './request-item-kind.js';
import type { RequestItem } from './request-item.js';
import { requestItemFields, withExampleSchemas } from './request-item-schema.js';

/** An item of the collection that leaves over HTTP, with the kind its file carries. */
export type SendableItem =
    | ({ kind: typeof REQUEST_ITEM_KIND } & RequestItem)
    | ({ kind: typeof GRAPHQL_REQUEST_ITEM_KIND } & GraphqlRequestItem)
    | ({ kind: typeof GRPC_REQUEST_ITEM_KIND } & GrpcRequestItem);

/** The kinds of item that leave over HTTP. */
export type SendableKind = SendableItem['kind'];

/**
 * The sendable item of one kind: what a table keyed by kind hands to its entry. An intersection,
 * so a generic over the kind still narrows to the one item.
 */
export type SendableOf<K extends SendableKind> = SendableItem & { kind: K };

/** Reads a sendable item by its kind, as the file says it: nobody guesses it from the fields. */
export const sendableItemSchema = z.discriminatedUnion('kind', [
    requestItemFields.extend({ kind: z.literal(REQUEST_ITEM_KIND) }).transform(withExampleSchemas),
    graphqlRequestItemFields
        .extend({ kind: z.literal(GRAPHQL_REQUEST_ITEM_KIND) })
        .transform(withExampleSchemas),
    grpcRequestItemFields
        .extend({ kind: z.literal(GRPC_REQUEST_ITEM_KIND) })
        .transform(withExampleSchemas),
]) satisfies z.ZodType<SendableItem>;
