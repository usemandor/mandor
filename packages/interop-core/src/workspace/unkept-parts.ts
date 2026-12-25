import { hasOwnScripts, type RequestSettings } from '@mandor/schema';

import { isRecord } from '../ir/is-record.js';
import type { OutlineLoss, UnwrittenKinds } from './outline-kind.js';
import type { ServerNotes } from './server-notes.js';
import { detailLossesOf, lostDetailsOf, type LostDetails } from './unkept-details.js';
import type {
    WorkspaceData,
    WorkspaceFolderNode,
    WorkspaceFolderSettings,
} from './workspace-data.js';

/**
 * What a level holds and a format may lose: each of its settings, the folders under it, and those
 * of its variables that are switched off, for a format that cannot say that.
 */
type LevelPart = keyof WorkspaceFolderSettings | 'folders' | 'items' | 'disabledVariables';

/** What a format says of each part it does not keep. A part not named here is kept. */
export type UnkeptParts = Partial<Record<LevelPart, OutlineLoss>>;

/**
 * What a format does not keep of a collection, and of a folder; for one with no level above the
 * collection, where the connections end up when the workspace has several collections; and what
 * it loses of an environment or of the globals that hold a variable switched off, of a connection
 * with a query parameter switched off, and of a message when no connection can hold it. What it
 * loses of a request and of a message is below; a format that names nothing keeps it all.
 */
export type UnkeptLevels = {
    collection: UnkeptParts;
    folder: UnkeptParts;
    /** Set when the document keeps no order of the collections: with several, they come by name. */
    collectionOrder?: OutlineLoss | undefined;
    connections?: OutlineLoss;
    /** Where the auth of the workspace ends up, for a format with no level above the collection. */
    workspaceAuth?: OutlineLoss;
    /** Set when the document has no field for the name of the workspace. */
    workspaceName?: OutlineLoss;
    /** Set when the document has no global variables: they end up in the collection. */
    globals?: OutlineLoss;
    environments?: OutlineLoss;
    /** Set when what says an address leaves as a server of the document. */
    asServer?: ServerNotes;
    /** Set when a doc leaves as a section of the description and not as a doc of its own. */
    docs?: OutlineLoss;
    /** Set when a variable cannot be marked secret: its value does not leave and the mark is gone. */
    secretMark?: OutlineLoss;
    connectionQueryOff?: OutlineLoss;
    /** Set when a connection has no place for its reconnection, keep-alive, size or environment. */
    connectionSettings?: OutlineLoss;
    /** Set when a script cannot be switched off: the ones that are off do not leave. */
    disabledScripts?: OutlineLoss;
    messagesNeedConnection?: OutlineLoss;
    /**
     * Whether it writes the scripts of a request and of its levels, as they are. Absent for the
     * format of Mandor itself, the only one that also keeps the scripts of a connection.
     */
    writesScripts?: boolean;
    request?: UnkeptOfRequest;
    message?: UnkeptOfMessage;
};

/**
 * A format that writes one operation for each method and address: the loss it names for a request
 * that has no operation of its own, and the methods it has an operation for, in lower case.
 */
export type RoutesRule = { loss: OutlineLoss; methods: readonly string[] };

/** What a format loses of a request. `settingsKept` lists the settings it has a place for. */
export type UnkeptOfRequest = {
    tags?: OutlineLoss;
    /** Set when the document writes the path of a request and not the address in front of it. */
    baseUrl?: OutlineLoss;
    /** Set when a GraphQL request leaves as the HTTP request it sends. */
    graphqlAsHttp?: OutlineLoss;
    /** Set when the document has one operation for each method and address. */
    routes?: RoutesRule;
    examples?: OutlineLoss;
    /** The examples of a GraphQL request, for a format that keeps them only on HTTP ones. */
    graphqlExamples?: OutlineLoss;
    /** The JSON Schemas of its body and of its answers. */
    schemas?: OutlineLoss;
    settingsKept?: readonly (keyof RequestSettings)[];
    /** The details a request holds and the format has no place for, and what it says of each. */
    lost?: LostDetails;
};

/**
 * What a format loses of a message: where it ends up, the details it has no place for, the name
 * it may be given by the address it travels on, and the acknowledgement it waits for.
 */
type UnkeptOfMessage = {
    byName?: OutlineLoss | undefined;
    details?: OutlineLoss;
    /** Set when the document names a message by its address, unless another one shares it. */
    named?: OutlineLoss;
    /** Set when the document has no place for the acknowledgement a message waits for. */
    acknowledgement?: OutlineLoss;
    /** Set when the document writes the schema as it is read, and one that does not read is lost. */
    schemaUnreadable?: OutlineLoss;
};

/** What a node of the outline says it loses, when it loses anything. */
export type LevelNote = { unkept?: OutlineLoss[] };

const HOLDS: Readonly<Record<LevelPart, (level: WorkspaceFolderNode) => boolean>> = {
    description: ({ settings }) => (settings.description ?? '') !== '',
    variables: ({ settings }) => settings.variables.length > 0,
    auth: ({ settings }) => settings.auth !== undefined,
    headers: ({ settings }) => settings.headers.length > 0,
    scripts: ({ settings }) => hasOwnScripts(settings.scripts),
    disabledVariables: ({ settings }) => settings.variables.some(({ enabled }) => !enabled),
    folders: ({ folders }) => folders.length > 0,
    items: ({ items }) => items.length > 0,
};

const IN_ORDER: readonly LevelPart[] = [
    'description',
    'variables',
    'disabledVariables',
    'auth',
    'headers',
    'scripts',
    'folders',
    'items',
];

/** What a level would lose in a format: the losses of the parts it holds, and nothing if none. */
export function unkeptOf(
    level: WorkspaceFolderNode,
    parts: UnkeptParts,
): OutlineLoss[] | undefined {
    const losses = IN_ORDER.filter((part) => HOLDS[part](level)).flatMap(
        (part) => parts[part] ?? [],
    );

    return losses.length === 0 ? undefined : losses;
}

/** The own scripts of a level or a request, when the format writes no script. */
export function ownScriptsLossOf(
    held: Record<string, unknown> | undefined,
    { writesScripts }: UnkeptLevels,
): OutlineLoss[] {
    return writesScripts === false && hasOwnScripts(held) ? ['scriptsNotCarried'] : [];
}

/** The scripts of a connection: no format but Mandor's own has a place for them. */
function connectionScriptsLossOf(
    held: Record<string, unknown> | undefined,
    { writesScripts }: UnkeptLevels,
): OutlineLoss[] {
    return writesScripts !== undefined && hasOwnScripts(held) ? ['scriptsNotCarried'] : [];
}

/** Whether a script of the level or the request is switched off. */
function hasSwitchedOffScripts(held: unknown): boolean {
    return (
        isRecord(held) &&
        Object.values(held).some((entry) => isRecord(entry) && entry['enabled'] === false)
    );
}

/**
 * What a format says of the scripts of a level or of a request: that it takes none, or, when it
 * takes them but cannot switch one off, that the ones switched off do not leave.
 */
export function scriptsLossesOf(
    held: Record<string, unknown> | undefined,
    unkept: UnkeptLevels,
): OutlineLoss[] {
    const dropped = ownScriptsLossOf(held, unkept);

    if (dropped.length > 0 || unkept.disabledScripts === undefined) {
        return dropped;
    }

    return hasSwitchedOffScripts(held) ? [unkept.disabledScripts] : [];
}

/** The note of a level, when the format loses something it holds. */
export function levelNoteOf(
    level: WorkspaceFolderNode,
    parts: UnkeptParts,
    unkept: UnkeptLevels,
): LevelNote {
    const losses = [
        ...(unkeptOf(level, parts) ?? []),
        ...(parts.scripts === undefined ? scriptsLossesOf(level.settings.scripts, unkept) : []),
    ];

    return losses.length === 0 ? {} : { unkept: [...new Set(losses)] };
}

/** The note of a collection: what it loses as a level, and its place when there are several. */
export function collectionNoteOf(level: WorkspaceFolderNode, unkept: UnkeptLevels): LevelNote {
    const own = levelNoteOf(level, unkept.collection, unkept).unkept ?? [];
    const losses = [
        ...(unkept.collectionOrder === undefined ? [] : [unkept.collectionOrder]),
        ...own,
    ];

    return losses.length === 0 ? {} : { unkept: losses };
}

/**
 * What a format says of where a message goes, and of the order of the collections, matters only
 * when there is more than one place a message could go and more than one collection to order.
 */
export function unkeptIn(data: WorkspaceData, unkept: UnkeptLevels): UnkeptLevels {
    const sockets = data.connections.filter(({ transport }) => transport === 'websocket');
    const ordered =
        data.collections.length > 1 ? unkept : { ...unkept, collectionOrder: undefined };

    return sockets.length > 1 || ordered.message === undefined
        ? ordered
        : { ...ordered, message: { ...ordered.message, byName: undefined } };
}

/** The note of what holds variables and no level: those switched off, and the ones marked secret. */
export function variablesNoteOf(
    variables: readonly { enabled: boolean; secret: boolean }[],
    unkept: UnkeptLevels,
): LevelNote {
    const losses = [
        ...(variables.some(({ enabled }) => !enabled) ? [unkept.environments] : []),
        ...(variables.some(({ secret }) => secret) ? [unkept.secretMark] : []),
    ].filter((loss) => loss !== undefined);

    return losses.length === 0 ? {} : { unkept: losses };
}

/** Whether the workspace has settings to show: an auth, globals, or a name the format cannot keep. */
export function hasSettings(data: WorkspaceData, unkept: UnkeptLevels): boolean {
    return data.auth !== undefined || data.globals.length > 0 || unkept.workspaceName !== undefined;
}

/** The note of the settings of the workspace: what becomes of its auth, and of its variables. */
export function settingsNoteOf(data: WorkspaceData, unkept: UnkeptLevels): LevelNote {
    const losses = [
        unkept.workspaceName,
        ...(data.auth === undefined ? [] : [unkept.workspaceAuth]),
        ...(data.globals.length === 0 ? [] : [unkept.globals]),
        ...(variablesNoteOf(data.globals, unkept).unkept ?? []),
    ].filter((loss) => loss !== undefined);

    return losses.length === 0 ? {} : { unkept: losses };
}

type OneConnection = WorkspaceData['connections'][number];

/** Whether the connection holds a setting beside its address, rows and auth. */
function holdsSettings(connection: OneConnection): boolean {
    const { autoConnect, handshake, keepalive, retry, websocket, environmentId } = connection;

    return [
        autoConnect,
        handshake,
        keepalive,
        retry,
        websocket?.maximumMessageSizeKiB,
        websocket?.verifyCertificate,
        environmentId,
    ].some((setting) => setting !== undefined && setting !== null);
}

/** What a format loses of a connection: where it ends up, what it holds, and the rows it keeps. */
export function connectionNoteOf(
    data: WorkspaceData,
    connection: OneConnection,
    unkept: UnkeptLevels,
): LevelNote {
    const queryOff = (connection.params ?? []).some(({ enabled }) => !enabled);
    const rows = { query: connection.params, headers: connection.headers, auth: connection.auth };
    const losses = [
        ...connectionScriptsLossOf(connection.scripts, unkept),
        unkept.asServer?.connection,
        ...(data.collections.length > 1 ? [unkept.connections] : []),
        ...(queryOff ? [unkept.connectionQueryOff] : []),
        ...(holdsSettings(connection) ? [unkept.connectionSettings] : []),
        ...detailLossesOf(rows, lostDetailsOf(unkept.request)),
    ].filter((loss) => loss !== undefined);

    return losses.length === 0 ? {} : { unkept: losses };
}

/** A message a format keeps inside a connection has no place when there is none to write. */
export function unwrittenIn(
    data: WorkspaceData,
    unwritten: UnwrittenKinds,
    { messagesNeedConnection }: UnkeptLevels,
): UnwrittenKinds {
    return messagesNeedConnection === undefined ||
        data.connections.some(({ transport }) => transport === 'websocket')
        ? unwritten
        : { ...unwritten, message: messagesNeedConnection };
}
