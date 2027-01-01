import {
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    MQTT_MESSAGE_ITEM_KIND,
    SOCKETIO_MESSAGE_ITEM_KIND,
} from '@mandor/schema';

import type { ImportResource } from './import-resource.js';
import type { ResourcePlace } from './resource-place.js';

/** The kinds of resource whose place in an app depends on what the app is for. */
export const STORABLE_KINDS = ['connection', 'message', 'request'] as const;

export type StorableKind = (typeof STORABLE_KINDS)[number];

function nothing(): null {
    return null;
}

/**
 * The kinds of item kept where another kind is: a GraphQL or gRPC request lives where requests
 * do, and a Socket.IO or MQTT message where messages do.
 */
const ITEM_KEPT_AS: ReadonlyMap<string, StorableKind> = new Map([
    [GRAPHQL_REQUEST_ITEM_KIND, 'request'],
    [GRPC_REQUEST_ITEM_KIND, 'request'],
    [MQTT_MESSAGE_ITEM_KIND, 'message'],
    [SOCKETIO_MESSAGE_ITEM_KIND, 'message'],
]);

/** What each place calls the thing it holds; the structure around the leaves names none. */
const NAMED_BY_PLACE: Record<ResourcePlace, (itemKind: string | null) => string | null> = {
    collection: nothing,
    connection: () => 'connection',
    doc: nothing,
    environment: nothing,
    folder: nothing,
    globals: nothing,
    'graphql-schema': nothing,
    'grpc-definition': nothing,
    item: (itemKind) => (itemKind === null ? null : (ITEM_KEPT_AS.get(itemKind) ?? itemKind)),
    model: nothing,
    response: nothing,
    workspace: nothing,
};

/**
 * Which kind of leaf a resource is, or null for the structure around the leaves (collections,
 * folders, environments, notes, models, the workspace), which every app keeps whatever it is for.
 */
export function storableKindOf({
    place,
    itemKind,
}: Pick<ImportResource, 'place' | 'itemKind'>): StorableKind | null {
    const named = NAMED_BY_PLACE[place](itemKind);

    return STORABLE_KINDS.find((kind) => kind === named) ?? null;
}
