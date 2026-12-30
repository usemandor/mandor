import {
    claimRoute,
    collectionResourceOf,
    fingerprintOf,
    type ImportResource,
    type InteropChannel,
    type InteropDocument,
    type InteropOperation,
    modelResourceOf,
    givenNameOf,
    nameSaid,
    type TakenRoutes,
} from '@mandor/interop-core';
import { type ItemOrigin, ownEventOf, SOCKETIO_MESSAGE_ITEM_KIND } from '@mandor/schema';

import { connectionsOfServers } from './connections-of-servers.js';
import { heldConnections } from './held-connections.js';
import { itemKindOfOperation, type SendableItemKind } from './item-kind-of-operation.js';
import { payloadOf, schemaOf } from './payload-of-message.js';
import { folderResourceOf, operationGroupOf, tagsBesideGroup } from './operation-group.js';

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
 * per group the document tags its traffic with, and one item per message of each operation: what
 * the client sends and, marked `incoming`, what the server does. An operation nothing tags sits at
 * the top of the collection. The item is named as the wire calls it, and carries its payload
 * schema embedded, copied whole — a schema shared by three operations is written three times, and
 * the copy is the price of an item that reads alone.
 */
export function importResourcesOf(document: InteropDocument): ImportResource[] {
    const collection = collectionResourceOf({
        name: document.name,
        description: document.description,
        origin: { kind: 'asyncapi', sourceId: document.sourceId },
    });
    const placing: Placing = { collection: collection.route, folders: new Map(), taken: new Map() };
    // What the client sends, and what Mandor wrote, claim their names and routes first and are
    // named among themselves: the rest of the contract moves none of what an import brought.
    const first = document.operations.filter(claimsFirst);
    const rest = document.operations.filter((operation) => !claimsFirst(operation));
    const items = [
        ...placedItems(first, crowdedChannelsOf(first), document, placing),
        ...placedItems(rest, crowdedChannelsOf(document.operations), document, placing),
    ];

    const { connections, notes } = heldConnections(connectionsOfServers(document));
    const noted = { ...collection, degradations: [...collection.degradations, ...notes] };

    const models = (document.models ?? []).map((model) =>
        modelResourceOf(model, { kind: 'asyncapi', sourceId: document.sourceId }),
    );

    return [...connections, noted, ...placing.folders.values(), ...models, ...items];
}

/** Where the items of a document go: its folders by the group they hold, and the ids taken in each. */
type Placing = {
    collection: string;
    folders: Map<string, ImportResource>;
    taken: TakenRoutes;
};

function claimsFirst(operation: InteropOperation): boolean {
    const sent = operation.direction === 'outgoing' && operation.reply !== true;

    return sent || nameSaid(operation) !== undefined;
}

/** The items of some operations; `crowded` are the channels an address cannot tell them apart on. */
function placedItems(
    operations: readonly InteropOperation[],
    crowded: ReadonlySet<string>,
    document: InteropDocument,
    placing: Placing,
): ImportResource[] {
    // The folders claim first, so what sits loose beside them never takes the segment of one.
    openFolders(operations, document, placing);

    return operations.map((operation) => itemResourceOf(operation, document, crowded, placing));
}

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
    crowded: ReadonlySet<string>,
    { collection, folders, taken }: Placing,
): ImportResource {
    const group = operationGroupOf(operation);
    const folder = group === undefined ? undefined : folders.get(group);
    const tags = tagsBesideGroup(operation, group);
    const name = nameSaid(operation) ?? nameOf(operation, document, crowded);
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
        route: claimRoute(taken, folder?.route ?? collection, name, 'message'),
        name,
        fields,
        origin: originOf(document.sourceId, { name, ...fields }),
        degradations: [],
    };
}

/**
 * One folder per group of traffic, in the order the operations come. The group name is the key: two
 * operations of one group land in the same folder even when the folder's route had to take a
 * suffix to stay apart from another group's.
 */
function openFolders(
    operations: readonly InteropOperation[],
    document: InteropDocument,
    { collection, folders, taken }: Placing,
): void {
    for (const group of operations.map(operationGroupOf)) {
        if (group !== undefined && !folders.has(group)) {
            const route = claimRoute(taken, collection, group, 'folder');

            folders.set(group, folderResourceOf(group, route, document));
        }
    }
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
        channelOf(document, operation.channel)?.template ?? addressOf(operation, document),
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
        ...(message?.binaryEncoding === undefined
            ? {}
            : { binaryEncoding: message.binaryEncoding }),
        ...(schema === undefined ? {} : { schema }),
        ...(description === undefined ? {} : { description }),
    };
}

/**
 * The keys the workspace answers with when the document leaves again: who guards the operation,
 * what its message calls itself apart from the item that carries it, and that it comes in. An
 * item that says nothing about its way is one the client sends.
 */
function bookkeepingOf(operation: InteropOperation): Record<string, unknown> {
    const name = operation.message?.name;
    const item = givenNameOf(operation);
    const messageName = name === undefined || name === item ? undefined : name;
    const comesIn = operation.direction !== 'outgoing';

    return {
        ...(comesIn ? { direction: operation.direction } : {}),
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
