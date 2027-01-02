import type { RepoChange } from '@mandor/git';
import {
    CHANNELS,
    CONNECTION_EDITABLE_FIELDS,
    connectionCreateRequestSchema,
    connectionDeleteRequestSchema,
    connectionListRequestSchema,
    connectionUpdateRequestSchema,
    failure,
    type ConnectionChanges,
    type Empty,
    type Err,
} from '@mandor/ipc';
import { FormatError, newId, URL_UNREADABLE, type Connection } from '@mandor/schema';
import {
    failureOf,
    guardedWrite,
    type HandlerIpc,
    nameOnDisk,
    rememberText,
    directlyIn,
    reportUnreadable,
    reshapeRepo,
    rootedHandler,
    type ToldAt,
    type UnreadableDeps,
} from '@mandor/host';
import {
    connectionFile,
    repoRelative,
    connectionTextWith,
    createConnection as writeConnection,
    deleteConnection as dropConnection,
    listConnections as readConnections,
    readConnection,
    readTextOrNull,
    updateConnection as editConnection,
    type ConnectionPatch,
    connectionsDir,
} from '@mandor/store-fs';

/**
 * The four channels a renderer uses to reach the connections of a workspace. They all write to
 * the active origin, which main alone knows the directory of. The scheme of every URL is
 * decided here, at the border of main, and not by the form that sent it.
 */
export function registerConnectionHandlers(ipc: HandlerIpc, reporting: UnreadableDeps): () => void {
    ipc.handle(CHANNELS.connectionCreate, (_event, raw) => createChannel(raw));
    ipc.handle(CHANNELS.connectionList, (_event, raw) => listChannel(reporting)(raw));
    ipc.handle(CHANNELS.connectionUpdate, (_event, raw) => updateChannel(raw));
    ipc.handle(CHANNELS.connectionDelete, (_event, raw) => deleteChannel(raw));

    return () => {
        ipc.removeHandler(CHANNELS.connectionCreate);
        ipc.removeHandler(CHANNELS.connectionList);
        ipc.removeHandler(CHANNELS.connectionUpdate);
        ipc.removeHandler(CHANNELS.connectionDelete);
    };
}

const createChannel = rootedHandler(
    connectionCreateRequestSchema,
    (root, { workspaceId, name, url, transport, headers, id = newId() }) =>
        reshapeRepo(
            {
                root,
                paths: (made: Connection) => [placeOf(root, workspaceId, made.id)],
                change: { kind: 'create-connection', name },
            },
            () =>
                writeConnection(root, workspaceId, {
                    id,
                    name,
                    url,
                    ...(transport === undefined ? {} : { transport }),
                    ...(headers === undefined ? {} : { headers }),
                }),
        ),
);

function listChannel({ notices, logger }: UnreadableDeps) {
    return rootedHandler(connectionListRequestSchema, async (root, { workspaceId }) => {
        const { connections, warnings } = await readConnections(root, workspaceId);

        reportUnreadable(notices, logger, warnings, directlyIn(connectionsDir(root, workspaceId)));

        for (const { id } of connections) {
            const text = await readTextOrNull(connectionFile(root, workspaceId, id));

            rememberText(root, placeOf(root, workspaceId, id), text);
        }

        return connections;
    });
}

/**
 * A url the contract refuses while the person types it is told on the connection with what to
 * fix: how it is written when it does not read as one, its scheme otherwise.
 */
const URL_REFUSED: readonly ToldAt[] = [
    { path: ['changes', 'url'], message: URL_UNREADABLE, code: 'ws-url-invalid' },
    { path: ['changes', 'url'], code: 'ws-url-scheme' },
];

/** A url the file refuses for the transport it dials is as much the person's to fix as a typed one. */
function updateFailureOf(error: unknown): Err {
    if (error instanceof FormatError && error.issues.includes('url')) {
        return failure('ws-url-scheme', error.message);
    }

    return failureOf(error);
}

// The edit may arrive at the very moment the window is going away — the renderer flushes what it
// owes on its way out — and `guardedWrite` holds it for the quit.
const updateChannel = rootedHandler(
    connectionUpdateRequestSchema,
    async (root, { workspaceId, connectionId, changes }) => {
        const patch = edited(changes);
        const path = placeOf(root, workspaceId, connectionId);

        await guardedWrite({
            root,
            path,
            // Started here, awaited after the turn: a save with a new name, which reads nothing,
            // does not overtake one sent before it.
            change: Promise.resolve(patch.name ?? nameOnDisk(root, path)).then(
                (name): RepoChange => ({ kind: 'update-connection', name }),
            ),
            oursFrom: (base) => connectionTextWith(base ?? '', patch),
            write: async () => {
                await editConnection(root, workspaceId, connectionId, patch);
            },
        });

        return readConnection(root, workspaceId, connectionId);
    },
    updateFailureOf,
    URL_REFUSED,
);

/** Where one connection sits inside the repo, spelled for git. */
function placeOf(root: string, workspaceId: string, connectionId: string): string {
    return repoRelative(root, connectionFile(root, workspaceId, connectionId));
}

/**
 * The id is opaque and the name lives in the file, so the history reads the name before the file
 * goes: there is nothing left on disk to take it from afterwards.
 */
const deleteChannel = rootedHandler(
    connectionDeleteRequestSchema,
    async (root, { workspaceId, connectionId }): Promise<Empty> => {
        const path = placeOf(root, workspaceId, connectionId);

        // Read in its turn: a change asked after this one must not take a turn ahead of it.
        const change = async (): Promise<RepoChange> => ({
            kind: 'delete-connection',
            name: await nameOnDisk(root, path),
        });

        await reshapeRepo({ root, paths: [path], change }, () =>
            dropConnection(root, workspaceId, connectionId),
        );

        return {};
    },
);

/**
 * Keeps only the fields the renderer actually sent. Zod spells an absent field as `undefined`,
 * and an `undefined` that reaches the store is not the same as an absent one: on an edit it
 * would erase the value on disk, and on a create it would step over the default the domain owns.
 */
function edited(changes: ConnectionChanges): ConnectionPatch {
    const result: ConnectionPatch = {};

    for (const field of CONNECTION_EDITABLE_FIELDS) {
        const value = changes[field];

        if (value !== undefined) {
            Object.assign(result, { [field]: value });
        }
    }

    // The scripts travel as `null` once none is left; on disk that is no scripts field at all.
    if (changes.scripts === null) {
        result.scripts = undefined;
    }

    return result;
}
