import {
    type CollectionItem,
    type ConnectionTransport,
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    MESSAGE_ITEM_KIND,
    OPERATION_ITEM_KIND,
    REQUEST_ITEM_KIND,
    SOCKETIO_MESSAGE_ITEM_KIND,
} from '@mandor/schema';

import type { BesideKind } from './workspace-data-in-scope.js';

export const OUTLINE_KINDS = [
    'collection',
    'connection',
    'doc',
    'docFolder',
    'environment',
    'eventStream',
    'folder',
    'graphql',
    'grpc',
    'message',
    'operation',
    'other',
    'request',
    'settings',
    'socketio',
    'socketioMessage',
] as const;

/** What a node of the outline is: the kinds a format can have no place for are the ones named. */
export type OutlineKind = (typeof OUTLINE_KINDS)[number];

export const OUTLINE_LOSSES = [
    'acknowledgementDropped',
    'authDetailsDropped',
    'authInEachOperation',
    'authOnceInDocument',
    'authMovedDown',
    'authNotWritten',
    'authOauthDropped',
    'authValuesDropped',
    'baseUrlReplaced',
    'binaryBodyDropped',
    'bodyOptionalDropped',
    'bodyTextRewritten',
    'collectionNameAsFolder',
    'collectionsByName',
    'connectionAsServer',
    'connectionAuthDropped',
    'connectionCredentialsDropped',
    'connectionDialingDropped',
    'connectionQueryOffDropped',
    'connectionSettingsDropped',
    'connectionsInFirstCollection',
    'disabledScriptsDropped',
    'disabledVariablesDropped',
    'docFoldersDropped',
    'docInDescription',
    'environmentAsServer',
    'exampleCookiesAsHeaders',
    'exampleDetailsDropped',
    'exampleTypeAsHeader',
    'examplesDropped',
    'fileFieldTypeDropped',
    'folderVariablesUnresolved',
    'foldersFlattened',
    'formFieldDetailsDropped',
    'unresolvedExamples',
    'globalsMovedDown',
    'graphqlAsPost',
    'graphqlSchemaDropped',
    'headersCopied',
    'headersInEachOperation',
    'headersMovedDown',
    'headersNotParameters',
    'headersOfTransmission',
    'itemUnreadable',
    'lineDetailsDropped',
    'messageDetailsDropped',
    'messagesInConnectionOfName',
    'messagesNeedConnection',
    'messagesNotHttp',
    'noConnections',
    'noEventStreams',
    'noGraphqlOperations',
    'noGraphqlSockets',
    'noGrpc',
    'noServerAddress',
    'noSocketio',
    'noVariables',
    'noWebsocketMessages',
    'noWorkspaceNotes',
    'operationIdDropped',
    'operationIdRepeated',
    'operationNameDropped',
    'pathParamDetailsDropped',
    'protoDropped',
    'repeatedNamesGrouped',
    'routeNotWritten',
    'rowsOnWhenRequired',
    'schemaUnreadable',
    'schemasDropped',
    'scriptsNotCarried',
    'secretMarkDropped',
    'settingsDropped',
    'socketioOwnKind',
    'summaryDropped',
    'tagsDropped',
    'workspaceNameDropped',
] as const;

/** What a format can say it loses: a code, because the words belong to the window that shows it. */
export type OutlineLoss = (typeof OUTLINE_LOSSES)[number];

/** Why a kind of node does not leave in a format; a kind that is not listed is written. */
export type UnwrittenKinds = Readonly<Partial<Record<OutlineKind, OutlineLoss>>>;

/**
 * A connection is told by its transport: a format may write the WebSocket ones and have no place
 * for Socket.IO, Server-Sent Events or GraphQL, which have protocols of their own.
 */
const CONNECTION_KINDS: Record<ConnectionTransport, OutlineKind> = {
    graphql: 'graphql',
    socketio: 'socketio',
    sse: 'eventStream',
    websocket: 'connection',
};

/**
 * The kind a format answers for when it names none for the one asked: Socket.IO, GraphQL and an
 * event stream are connections, and an operation and a Socket.IO message are messages.
 */
const FALLBACK_KINDS: Partial<Record<OutlineKind, OutlineKind>> = {
    eventStream: 'connection',
    graphql: 'connection',
    operation: 'message',
    socketio: 'connection',
    socketioMessage: 'message',
};

/** The kinds of item the outline tells apart; anything else is `other`. A GraphQL request is one. */
const ITEM_KINDS = new Map<string, OutlineKind>([
    [MESSAGE_ITEM_KIND, 'message'],
    [OPERATION_ITEM_KIND, 'operation'],
    [SOCKETIO_MESSAGE_ITEM_KIND, 'socketioMessage'],
    [REQUEST_ITEM_KIND, 'request'],
    [GRAPHQL_REQUEST_ITEM_KIND, 'request'],
    [GRPC_REQUEST_ITEM_KIND, 'grpc'],
]);

/** The kind a connection of this transport is outlined as. */
export function connectionKindOf(transport: ConnectionTransport): OutlineKind {
    return CONNECTION_KINDS[transport];
}

/** What of the workspace each kind of node is, for the kinds that may go along with a collection. */
const BESIDE_KINDS: Partial<Record<OutlineKind, BesideKind>> = {
    connection: 'connection',
    doc: 'doc',
    docFolder: 'doc',
    environment: 'environment',
    eventStream: 'connection',
    graphql: 'connection',
    socketio: 'connection',
};

/** The kind a format names in its `beside` for this node; none for what a collection holds itself. */
export function besideKindOf(kind: OutlineKind): BesideKind | undefined {
    return BESIDE_KINDS[kind];
}

/** The kind an item is outlined as. */
export function itemKindOf(item: CollectionItem): OutlineKind {
    return ITEM_KINDS.get(item.kind) ?? 'other';
}

/** Why the format leaves this kind out, or undefined when it writes it. */
export function unwrittenReasonOf(
    kind: OutlineKind,
    unwritten: UnwrittenKinds,
): OutlineLoss | undefined {
    const fallback = FALLBACK_KINDS[kind];

    return unwritten[kind] ?? (fallback === undefined ? undefined : unwritten[fallback]);
}
