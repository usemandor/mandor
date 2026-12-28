import {
    type CollectionItem,
    inheritedHeaders,
    isSentOverHttp,
    parseHttpSend,
} from '@mandor/schema';

import type {
    InteropDocument,
    InteropOperation,
    InteropPayloadSchema,
} from '../ir/interop-document.js';
import { namedApart } from '../import/named-apart.js';
import { describedByItsCollection, documentDescriptionOf } from './document-description.js';
import { withFoldersApart } from './folders-apart.js';
import { collectionsWithItems, TAG_SEPARATOR } from './tag-paths.js';
import { groupsOfWorkspace } from './groups-of-workspace.js';
import { operationOfItem } from './operation-of-item.js';
import {
    operationOfRequest,
    type RequestFolder,
    type RequestSecurity,
} from './operation-of-request.js';
import { namedByLevel, takenResponses, withResponses } from './with-taken-responses.js';
import { channelNameOf } from './channels-of-workspace.js';
import { documentChannelsOf } from './document-channels.js';
import { registerItemSchema } from './register-item-schema.js';
import { requestServersOf, type RequestServers } from './request-servers.js';
import { placedRequestOf, requestsOfWorkspace } from './requests-of-workspace.js';
import { authsOfWorkspace, connectionAuthOf } from './auths-of-workspace.js';
import { defaultSecurityOf, schemesOf } from './security-of-auth.js';
import { connectionServersOf } from './servers-of-connections.js';
import { serversOfWorkspace } from './servers-of-workspace.js';
import { walkedFolders, type WalkedFolder, type WalkedLevel } from './walked-folders.js';
import { withoutOperations } from './without-operations.js';
import { documentModelsOf } from './workspace-models.js';
import type { WorkspaceCollectionSource, WorkspaceData } from './workspace-data.js';

/**
 * The workspace as the same intermediate model an import produces — the road in, read the
 * other way. What the workspace holds, the document says again; what the workspace never kept,
 * nobody invents: a workspace of messages alone speaks no HTTP, and its document is the one it
 * always was — the servers of the connections, no security, no default.
 */
export function workspaceToIr(source: WorkspaceData): InteropDocument {
    const sent = withoutOperations(source);
    const byCollection = isTaggedByCollection(sent);
    const workspace = describedByItsCollection(withNamesApart(sent, byCollection));
    const schemas: Record<string, InteropPayloadSchema> = {};
    const schemes = schemesOf(authsOfWorkspace(workspace, itemsOf(workspace)));
    const http = httpOf(workspace, schemes.nameOf, byCollection);
    const operations = namedApart(operationsOf(workspace, http, schemas), workspace.name);
    const groups = groupsOfWorkspace(workspace, nameOf(http), byCollection);
    const description = documentDescriptionOf(workspace);
    const offered = connectionServersOf(workspace, (connection) =>
        defaultSecurityOf(connectionAuthOf(connection, workspace), schemes.nameOf),
    );
    const carriers = offered.map(({ server, connection }) => ({
        ...connection,
        name: server.name,
    }));

    return {
        name: workspace.name,
        ...(workspace.version === undefined ? {} : { version: workspace.version }),
        ...(description === undefined ? {} : { description }),
        sourceId: '',
        servers: serversOfWorkspace(workspace, requestsOfWorkspace(workspace), offered),
        security: schemes.security,
        channels: documentChannelsOf(itemsOf(workspace), carriers, operations),
        operations,
        defaultSecurity: http?.defaultSecurity ?? [],
        payloadSchemas: schemas,
        ...documentModelsOf(workspace),
        notes: [],
        extras: {},
        ...(groups.length === 0 ? {} : { groups }),
    };
}

/**
 * A document of requests tags a folder by its path. With several collections every path starts at
 * its collection, so no two of them say the same.
 */
function isTaggedByCollection(workspace: WorkspaceData): boolean {
    return (
        itemsOf(workspace).some((item) => isSentOverHttp(item.kind)) &&
        collectionsWithItems(workspace.collections).length > 1
    );
}

/** A document knows its folders and its servers by name: two of one name would be one. */
function withNamesApart(workspace: WorkspaceData, byCollection: boolean): WorkspaceData {
    const tagged = byCollection
        ? { ...workspace, collections: namedApart(workspace.collections, workspace.name) }
        : withFoldersApart(workspace);

    return {
        ...tagged,
        connections: namedApart(workspace.connections, workspace.name),
    };
}

/** The folder an operation hangs from, and the levels whose headers its request sends. */
type OperationFolder = RequestFolder & { levels: readonly WalkedLevel[] };

/** The HTTP side of the document: the default scheme, who names them and where each goes. */
type HttpPart = RequestSecurity & {
    servers: RequestServers;
    defaultSecurity: string[];
    /** Whether the path of a tag starts at its collection. */
    byCollection: boolean;
};

/**
 * The part a workspace with requests adds: its servers speak of environments, and its default is
 * the workspace's own scheme; an operation that answers nothing inherits it.
 */
function httpOf(
    workspace: WorkspaceData,
    nameOf: RequestSecurity['nameOf'],
    byCollection: boolean,
): HttpPart | undefined {
    if (!itemsOf(workspace).some((item) => isSentOverHttp(item.kind))) {
        return undefined;
    }

    return {
        defaultSecurity: defaultSecurityOf(workspace.auth, nameOf),
        nameOf,
        servers: requestServersOf(workspace, requestsOfWorkspace(workspace)),
        byCollection,
    };
}

function itemsOf(workspace: WorkspaceData): readonly CollectionItem[] {
    return workspace.collections.flatMap((collection) => [
        ...walkedFolders(collection.folders, undefined).flatMap(({ folder }) => folder.items),
        ...collection.items,
    ]);
}

/** Who names a scheme: nobody, in a workspace whose document speaks no HTTP. */
function nameOf(http: HttpPart | undefined): RequestSecurity['nameOf'] {
    return http?.nameOf ?? (() => null);
}

function operationsOf(
    workspace: WorkspaceData,
    http: HttpPart | undefined,
    schemas: Record<string, InteropPayloadSchema>,
): InteropDocument['operations'] {
    const operations: InteropOperation[] = [];

    for (const collection of workspace.collections) {
        const tag = collectionTag(collection);

        operations.push(...folderOperationsOf(collection, http, schemas));

        for (const item of collection.items) {
            operations.push(operationOf(item, tag, http, schemas));
        }
    }

    return operations;
}

/** The requests of the folders of one collection, each with the tag of its folder. */
function folderOperationsOf(
    collection: WorkspaceCollectionSource,
    http: HttpPart | undefined,
    schemas: Record<string, InteropPayloadSchema>,
): InteropOperation[] {
    const operations: InteropOperation[] = [];

    for (const walked of walkedFolders(
        collection.folders,
        collection.settings.auth,
        [],
        [collection],
    )) {
        const tag = folderTag(walked, collection.name, http);

        for (const item of walked.folder.items) {
            operations.push(operationOf(item, tag, http, schemas));
        }
    }

    return operations;
}

/** The tag the requests at the top of a collection carry: its name, and the auth it speaks. */
function collectionTag(collection: WorkspaceCollectionSource): OperationFolder {
    const { auth } = collection.settings;

    return {
        name: collection.name,
        ...(auth === undefined ? {} : { auth }),
        levels: [collection],
    };
}

/**
 * The tag a folder's requests carry: its path in a document of requests; in one of messages, the
 * folder of the first level, which deeper ones flatten into. The auth is the closest.
 */
function folderTag(
    { path, auth, levels }: WalkedFolder,
    collection: string,
    http: HttpPart | undefined,
): OperationFolder {
    const names = http?.byCollection === true ? [collection, ...path] : path;

    return {
        name: http === undefined ? (path[0] ?? '') : names.join(TAG_SEPARATOR),
        ...(auth === undefined ? {} : { auth }),
        levels,
    };
}

function operationOf(
    item: CollectionItem,
    folder: OperationFolder,
    http: HttpPart | undefined,
    schemas: Record<string, InteropPayloadSchema>,
): InteropOperation {
    if (isSentOverHttp(item.kind)) {
        const taken = takenResponses(item, folder.levels);
        const operation = operationOfRequest(
            withResponses(withInheritedHeaders(item, folder.levels), taken),
            folder,
            http ?? { nameOf: () => null, defaultSecurity: [] },
            http?.servers.of(placedRequestOf(item, folder.levels)),
        );

        return namedByLevel(operation, taken);
    }

    return operationOfItem(
        item,
        channelNameOf(item),
        folder.name,
        registerItemSchema(item, schemas),
    );
}

/**
 * The request with the lines it sends: a document has no levels to keep them in, so each operation
 * says what its request inherits, as parameters of its own.
 */
function withInheritedHeaders(
    item: CollectionItem,
    levels: readonly WalkedLevel[],
): CollectionItem {
    const { sent } = inheritedHeaders(levels, parseHttpSend(item).headers);

    return { ...item, body: { ...item.body, headers: sent } };
}
