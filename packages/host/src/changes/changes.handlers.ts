import {
    listChanges,
    readChange,
    unitFiles,
    unsyncedChanges,
    type ChangeFile as GitChangeFile,
} from '@mandor/git';
import {
    CHANNELS,
    changeDiffRequestSchema,
    changeReadRequestSchema,
    changesListRequestSchema,
    changesPendingRequestSchema,
    changesRestoreRequestSchema,
    changeUndoRequestSchema,
    failure,
    success,
    type ChangeDetail,
    type ChangeDiff,
    type ChangeFile as ShownFile,
    type ChangeList,
    type ChangesPending,
    type Result,
    type UndoAnswer,
} from '@mandor/ipc';
import { loadRepo } from '@mandor/store-fs';
import type { ZodType } from 'zod';

import { failureOf } from '../ipc/failure-of.js';
import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { activeRepo } from '../origin/active-repo.js';
import { ensureOriginCopy } from '../origin/ensure-origin-copy.js';
import { flushCommits } from '../repo/commit-scheduler.js';
import { storedOriginById } from '../origin/stored-origin-by-id.js';
import { diffOfFile } from './diff-of-file.js';
import { restoreDeleted, undoInTurn } from './undo-in-turn.js';

type ChangesHandlerDeps = {
    userDataDir: string;
};

type Asked<R> = {
    schema: ZodType<R>;
    raw: unknown;
};

/** Checks what the window sent before any of it reaches git. */
async function checked<R, T>(
    asked: Asked<R>,
    work: (request: R) => Promise<Result<T>>,
): Promise<Result<T>> {
    const request = asked.schema.safeParse(asked.raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    try {
        return await work(request.data);
    } catch (error) {
        return failureOf(error);
    }
}

/** A request about one origin of the list, the open one or another, at its copy on disk. */
function inOrigin<R extends { id: string }, T>(
    deps: ChangesHandlerDeps,
    asked: Asked<R>,
    work: (root: string, request: R) => Promise<Result<T>>,
): Promise<Result<T>> {
    return checked(asked, async (request) => {
        const found = await storedOriginById(deps.userDataDir, request.id);

        if (!found.ok) {
            return found;
        }

        await ensureOriginCopy(deps.userDataDir, found.value);

        return work(found.value.root, request);
    });
}

function list(deps: ChangesHandlerDeps, raw: unknown): Promise<Result<ChangeList>> {
    return inOrigin(deps, { schema: changesListRequestSchema, raw }, async (root, request) => {
        // What was just done is still waiting for its calm: the history asked for shows it.
        await flushCommits(root);

        return success(await listChanges(root, request));
    });
}

/** A file as the window hears of it, without where it is. */
function shownFile(file: GitChangeFile): ShownFile {
    const { workspace, collection, kind, mark, name, method, added, removed } = file;

    return { workspace, collection, kind, mark, name, method, added, removed };
}

/** Where each file is stays here: the window names it by its place in the list. */
function read(deps: ChangesHandlerDeps, raw: unknown): Promise<Result<ChangeDetail>> {
    return inOrigin(deps, { schema: changeReadRequestSchema, raw }, async (root, { change }) => {
        const found = await readChange(root, change);

        if (found === null) {
            return failure('not-found', `unknown change: ${change}`);
        }

        const files = found.files.map(shownFile);

        return success({ ...found, files });
    });
}

function diff(deps: ChangesHandlerDeps, raw: unknown): Promise<Result<ChangeDiff>> {
    return inOrigin(deps, { schema: changeDiffRequestSchema, raw }, async (root, request) => {
        const found = await diffOfFile(root, request);

        if (found === null) {
            return failure('not-found', `unknown file of change: ${request.change}`);
        }

        return success(found);
    });
}

function undo(deps: ChangesHandlerDeps, raw: unknown): Promise<Result<UndoAnswer>> {
    return inOrigin(deps, { schema: changeUndoRequestSchema, raw }, async (root, request) => {
        const { change, file, rename } = request;
        const files = file === undefined ? undefined : await unitFiles(root, change, file);

        if (files?.length === 0) {
            return success({ status: 'nothing' });
        }

        const paths = files?.map((each) => each.path);

        return success(await undoInTurn(root, change, { paths, rename }));
    });
}

/** The root of the origin a restore is about: the one named, or the one the window works in. */
async function rootOf(deps: ChangesHandlerDeps, id: string | undefined): Promise<Result<string>> {
    if (id === undefined) {
        const open = activeRepo();

        return open.ok ? success(open.value.root) : open;
    }

    const found = await storedOriginById(deps.userDataDir, id);

    return found.ok ? success(found.value.root) : found;
}

/** The «Undo» of a notice. */
function restore(deps: ChangesHandlerDeps, raw: unknown): Promise<Result<UndoAnswer>> {
    return checked({ schema: changesRestoreRequestSchema, raw }, async (request) => {
        const { id, things, rename } = request;
        const root = await rootOf(deps, id);

        if (!root.ok) {
            return root;
        }

        return success(await restoreDeleted(root.value, things, rename));
    });
}

function pending(deps: ChangesHandlerDeps, raw: unknown): Promise<Result<ChangesPending>> {
    return inOrigin(deps, { schema: changesPendingRequestSchema, raw }, async (root) => {
        const unsynced = await unsyncedChanges(root);

        const { workspaces } = await loadRepo(root);

        return success({ pending: unsynced?.size ?? null, workspaces: workspaces.length });
    });
}

/**
 * The channels of the history of an origin. A renderer asks by ids and places in a list: no
 * path, ref or git argument of its own reaches this side.
 */
export function registerChangesHandlers(ipc: HandlerIpc, deps: ChangesHandlerDeps): () => void {
    ipc.handle(CHANNELS.changesList, (_event, raw) => list(deps, raw));
    ipc.handle(CHANNELS.changesRead, (_event, raw) => read(deps, raw));
    ipc.handle(CHANNELS.changesDiff, (_event, raw) => diff(deps, raw));
    ipc.handle(CHANNELS.changesUndo, (_event, raw) => undo(deps, raw));
    ipc.handle(CHANNELS.changesRestore, (_event, raw) => restore(deps, raw));
    ipc.handle(CHANNELS.changesPending, (_event, raw) => pending(deps, raw));

    return () => {
        ipc.removeHandler(CHANNELS.changesList);
        ipc.removeHandler(CHANNELS.changesRead);
        ipc.removeHandler(CHANNELS.changesDiff);
        ipc.removeHandler(CHANNELS.changesUndo);
        ipc.removeHandler(CHANNELS.changesRestore);
        ipc.removeHandler(CHANNELS.changesPending);
    };
}
