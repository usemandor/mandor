import {
    claimRoute,
    collectionResourceOf,
    fingerprintOf,
    type ImportResource,
    type InteropChannel,
    type InteropDocument,
    type InteropOperation,
    socketResources,
    type TakenRoutes,
} from '@mandor/interop-core';
import { type ItemOrigin, ownEventOf, SOCKETIO_MESSAGE_ITEM_KIND } from '@mandor/schema';

import { connectionResourceOf } from './import-connection-resource.js';
import { itemKindOfOperation, type SendableItemKind } from './item-kind-of-operation.js';
import { payloadOf, schemaOf } from './payload-of-message.js';
import { operationGroupOf, tagsBesideGroup } from './operation-group.js';

/** What each kind of message writes of the address of its channel. */
const ADDRESS_FIELDS: Record<
    SendableItemKind,
    (address: string, name: string) => Record<string, unknown>
> = {
    message: channelFields,
    [SOCKETIO_MESSAGE_ITEM_KIND]: eventFields,
};

// The envelope keys the collection owns. A document key by one of these names would write over
// the envelope itself, so it is kept aside instead of spread into the item.
const ENVELOPE_KEYS = new Set(['kind', 'name', 'tags', 'origin']);

/**
 * The whole document as the resources a workspace holds: one connection per server, one folder
 * per group the document tags its traffic with, and one item per operation the client can send —
 * the collection is a palette of things to emit, not a list of things to expect. The item is named
 * as the wire calls it, and carries its payload schema embedded, copied whole — a schema shared
 * by three operations is written three times, and the copy is the price of an item that reads
 * alone.
 */
export function importResourcesOf(document: InteropDocument): ImportResource[] {
    const collection = collectionResourceOf({
        name: document.name,
        description: document.description,
        origin: { kind: 'asyncapi', sourceId: document.sourceId },
    });
    const sendable = document.operations.filter((operation) => operation.direction === 'outgoing');
    const claims: Claims = {
        folders: new Map(),
        taken: new Map(),
        crowded: crowdedChannelsOf(sendable),
    };

    const items = sendable.map((operation) =>
        itemResourceOf(operation, document, claims, collection.route),
    );

    return [
        ...socketResources(
            [{ sourceId: document.sourceId, sockets: document.servers }],
            connectionResourceOf,
        ),
        collection,
        ...claims.folders.values(),
        ...items,
    ];
}

/** What an import keeps while it writes: the folders it opened and the ids taken in each one. */
type Claims = {
    folders: Map<string, ImportResource>;
    taken: TakenRoutes;
    /** The channels more than one item travels: an address cannot tell those items apart. */
    crowded: ReadonlySet<string>;
};

function crowdedChannelsOf(operations: readonly InteropOperation[]): Set<string> {
    const counts = new Map<string, number>();

    for (const { channel } of operations) {
        counts.set(channel, (counts.get(channel) ?? 0) + 1);
    }

    return new Set([...counts].filter(([, count]) => count > 1).map(([channel]) => channel));
}

function itemResourceOf(
    operation: InteropOperation,
    document: InteropDocument,
    claims: Claims,
    collection: string,
): ImportResource {
    const group = operationGroupOf(operation, document);
    const folder = folderRouteOf(group, document, claims, collection);
    const tags = tagsBesideGroup(operation, group);
    const name = nameOf(operation, document, claims.crowded);
    const itemKind = itemKindOfOperation(operation);
    const fields = {
        ...fieldsOf(
            operation,
            document,
            ADDRESS_FIELDS[itemKind](addressOf(operation, document), name),
        ),
        ...(tags.length === 0 ? {} : { tags }),
    };

    return {
        place: 'item',
        itemKind,
        route: claimRoute(claims.taken, folder, name, 'message'),
        name,
        fields,
        origin: originOf(document.sourceId, { name, ...fields }),
        degradations: [],
    };
}

/**
 * Where the folder a group of traffic travels under is, written once and shared by its items. The
 * group name is the key: two operations of one group land in the same folder even when the
 * folder's route had to take a suffix to stay apart from another group's. Its doc is what the tags
 * of the document say of the group.
 */
function folderRouteOf(
    name: string,
    document: InteropDocument,
    claims: Claims,
    collection: string,
): string {
    const standing = claims.folders.get(name);

    if (standing !== undefined) {
        return standing.route;
    }

    const route = claimRoute(claims.taken, collection, name, 'folder');
    const description = document.groups?.find((group) => group.path[0] === name)?.description;

    claims.folders.set(name, {
        place: 'folder',
        itemKind: null,
        route,
        name,
        fields: { name, ...(description === undefined ? {} : { description }) },
        origin: { kind: 'asyncapi', sourceId: document.sourceId },
        degradations: [],
    });

    return route;
}

/**
 * The channel address is the string that actually travels on the wire. Operation ids tend to be
 * handler-derived names (`handleLoginWeb.receive`), so they are only the last fallback for a
 * document that addresses nothing — and the name of an operation whose address another one
 * shares, which would otherwise be called alike.
 */
function nameOf(
    operation: InteropOperation,
    document: InteropDocument,
    crowded: ReadonlySet<string>,
): string {
    if (crowded.has(operation.channel)) {
        return operation.name;
    }

    const candidates = [
        addressOf(operation, document),
        operation.message?.name,
        operation.channel,
        operation.name,
    ];

    return (
        candidates.find((value) => typeof value === 'string' && value.trim() !== '') ??
        operation.name
    );
}

/**
 * The identity the item will carry, with the fingerprint of what this import owns — the name
 * and the fields, no more. The next import hashes the item the same way: equal means it is
 * still exactly what the import wrote, different means a person edited it since.
 */
function originOf(sourceId: string, owned: Record<string, unknown>): ItemOrigin {
    return { kind: 'asyncapi', sourceId, fingerprint: fingerprintOf(owned) };
}

/** What the message is sent to: the event it says, or the address of its channel. */
function addressOf(operation: InteropOperation, document: InteropDocument): string {
    return operation.event ?? channelOf(document, operation.channel)?.address ?? operation.channel;
}

function channelFields(address: string): Record<string, unknown> {
    return { channel: address };
}

function eventFields(address: string, name: string): Record<string, unknown> {
    const event = ownEventOf({ name, event: address });

    return event === undefined ? {} : { event };
}

function fieldsOf(
    operation: InteropOperation,
    document: InteropDocument,
    addressed: Record<string, unknown>,
): Record<string, unknown> {
    const message = operation.message;

    return {
        ...addressed,
        ...knownFieldsOf(operation, document),
        ...bookkeepingOf(operation),
        ...looseExtras(message?.extras),
    };
}

function knownFieldsOf(
    operation: InteropOperation,
    document: InteropDocument,
): Record<string, unknown> {
    const channel = channelOf(document, operation.channel);
    const message = operation.message;
    const schema = schemaOf(message, document);
    const described = message?.extras['description'];
    const description = typeof described === 'string' ? described : channel?.description;

    return {
        payload: payloadOf(message, document),
        payloadType: message?.payloadType ?? 'json',
        ...(schema === undefined ? {} : { schema }),
        ...(description === undefined ? {} : { description }),
    };
}

/**
 * The keys the workspace answers with when the document leaves again: who guards the operation,
 * and what its message calls itself apart from the item that carries it. The way it flows is
 * not one: only what the client sends becomes an item, and an item that says nothing flows
 * that way.
 */
function bookkeepingOf(operation: InteropOperation): Record<string, unknown> {
    const name = operation.message?.name;
    const messageName = name === undefined || name === operation.name ? undefined : name;

    return {
        ...(operation.security.length === 0 ? {} : { security: operation.security }),
        ...(messageName === undefined ? {} : { messageName }),
    };
}

function channelOf(document: InteropDocument, name: string): InteropChannel | undefined {
    return document.channels.find((each) => each.name === name);
}

/**
 * What the document carried that no field claimed rides into the item as loose keys of the
 * envelope — the wrapper keeps what Mandor does not understand. The keys the envelope owns
 * are left out: writing over them would be writing over the item itself.
 */
function looseExtras(extras: Record<string, unknown> | undefined): Record<string, unknown> {
    const loose: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(extras ?? {})) {
        if (!ENVELOPE_KEYS.has(key)) {
            loose[key] = value;
        }
    }

    return loose;
}
