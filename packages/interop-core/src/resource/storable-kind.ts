import {
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_MESSAGE_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    MESSAGE_ITEM_KIND,
    MQTT_MESSAGE_ITEM_KIND,
    OPERATION_ITEM_KIND,
    REQUEST_ITEM_KIND,
    SOCKETIO_MESSAGE_ITEM_KIND,
    STOMP_MESSAGE_ITEM_KIND,
    type ItemKind,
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
 * Where each kind of item is kept: what is sent once lives where requests do, and what goes over
 * an open connection where messages do. Every kind is named, so a new one cannot be forgotten.
 */
const KEPT_AS: Record<ItemKind, StorableKind> = {
    [GRAPHQL_REQUEST_ITEM_KIND]: 'request',
    [GRPC_MESSAGE_ITEM_KIND]: 'message',
    [GRPC_REQUEST_ITEM_KIND]: 'request',
    [MESSAGE_ITEM_KIND]: 'message',
    [MQTT_MESSAGE_ITEM_KIND]: 'message',
    [OPERATION_ITEM_KIND]: 'message',
    [REQUEST_ITEM_KIND]: 'request',
    [SOCKETIO_MESSAGE_ITEM_KIND]: 'message',
    [STOMP_MESSAGE_ITEM_KIND]: 'message',
};

const ITEM_KEPT_AS: ReadonlyMap<string, StorableKind> = new Map(Object.entries(KEPT_AS));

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
    item: (itemKind) => (itemKind === null ? null : (ITEM_KEPT_AS.get(itemKind) ?? null)),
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
