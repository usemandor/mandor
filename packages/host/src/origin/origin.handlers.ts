import { remoteReachable } from '@mandor/git';
import {
    CHANNELS,
    failure,
    originAddRequestSchema,
    originEmptyRequestSchema,
    originSwitchRequestSchema,
    success,
    type ActiveOrigin,
    type OpenedOrigin,
    type Result,
} from '@mandor/ipc';
import { OriginUrlError, splitOriginUrl, type Origin, type OriginSyncState } from '@mandor/schema';
import {
    emptyRepo,
    globalsFile,
    listOrigins,
    loadRepo,
    rememberOrigin,
    repoRelative,
    type StoredOrigin,
    toOrigin,
    watchOrigins,
    writeActiveOrigin,
} from '@mandor/store-fs';

import { failureOf } from '../ipc/failure-of.js';
import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { reshapeRepo } from '../repo/reshape-repo.js';
import { trackWrite } from '../runtime/write-drain.js';
import { activeOrigin } from './active-origin.js';
import {
    announceImport,
    isFollowing,
    announceOrigins,
    openSyncState,
    originReady,
} from './origin-runtime.js';
import { migrateOrigin } from '../repo/migrate-origin.js';
import { addOrigin } from './add-origin.js';
import { ensureOriginCopy } from './ensure-origin-copy.js';
import { followOrigin } from './follow-origin.js';
import { leaveActiveOrigin } from './leave-active-origin.js';
import { forgetToldFiles } from '../notice/file-notice.js';
import { reportUnreadable } from '../notice/unreadable-files.js';
import type { OriginHandlerDeps } from './origin-handler-deps.js';
import { listedWorkspaces } from '../workspace/listed-workspace.js';
import { checkOrigin, removeOrigin, renameOrigin } from './origin-manage.js';
import { storedOriginById } from './stored-origin-by-id.js';

/**
 * The channels a renderer uses to reach an origin. It never learns a path layout, a git
 * command or a YAML file: it asks for origins, adds and empties them, checks whether one
 * answers, renames and forgets them, and switches between them by id.
 */
export function registerOriginHandlers(ipc: HandlerIpc, deps: OriginHandlerDeps): () => void {
    ipc.handle(CHANNELS.originActive, () =>
        Promise.resolve(success<ActiveOrigin>({ id: activeOrigin()?.id ?? null })),
    );
    ipc.handle(CHANNELS.originAdd, (_event, raw) => add(deps, raw));
    ipc.handle(CHANNELS.originCheck, (_event, raw) => checkOrigin(deps, raw));
    ipc.handle(CHANNELS.originEmpty, (_event, raw) => empty(deps, raw));
    ipc.handle(CHANNELS.originList, () => list(deps));
    ipc.handle(CHANNELS.originRemove, (_event, raw) => removeOrigin(deps, raw));
    ipc.handle(CHANNELS.originRename, (_event, raw) => renameOrigin(deps, raw));
    ipc.handle(CHANNELS.originState, () =>
        Promise.resolve(success<OriginSyncState | null>(openSyncState())),
    );
    ipc.handle(CHANNELS.originSwitch, (_event, raw) => switchTo(deps, raw));

    // An agent adds origins from its own process: the window learns of them as they are written.
    const listed = watchOrigins(deps.userDataDir, announceOrigins, (error) => {
        deps.logger.log('warn', `origins added outside the app will not be seen: ${String(error)}`);
    });

    return () => {
        listed.dispose();
        ipc.removeHandler(CHANNELS.originActive);
        ipc.removeHandler(CHANNELS.originAdd);
        ipc.removeHandler(CHANNELS.originCheck);
        ipc.removeHandler(CHANNELS.originEmpty);
        ipc.removeHandler(CHANNELS.originList);
        ipc.removeHandler(CHANNELS.originRemove);
        ipc.removeHandler(CHANNELS.originRename);
        ipc.removeHandler(CHANNELS.originState);
        ipc.removeHandler(CHANNELS.originSwitch);
    };
}

/** The list the renderer sees. The root of each origin stays in main and never crosses. */
async function list(deps: OriginHandlerDeps): Promise<Result<Origin[]>> {
    try {
        const stored = await listOrigins(deps.userDataDir);

        return success(stored.map(toOrigin));
    } catch (error) {
        return failureOf(error);
    }
}

/**
 * An origin enters the list only after answering: main asks the url for its refs, and an
 * origin that does not answer is refused with a reason, never stored in silence.
 */
async function add(deps: OriginHandlerDeps, raw: unknown): Promise<Result<Origin>> {
    const request = originAddRequestSchema.safeParse(raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    try {
        const split = splitOriginUrl(request.data.url);

        await remoteReachable({ ...split, attended: true });

        const stored = await addOrigin(deps, request.data);

        return success(toOrigin(stored));
    } catch (error) {
        if (error instanceof OriginUrlError) {
            return failure('bad-request', error.message);
        }

        return failure('origin-unreachable', String(error));
    }
}

/**
 * Emptying removes the workspaces and the global variables of an origin and keeps the origin.
 * Local can be emptied.
 */
async function empty(deps: OriginHandlerDeps, raw: unknown): Promise<Result<object>> {
    const request = originEmptyRequestSchema.safeParse(raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    try {
        const found = await storedOriginById(deps.userDataDir, request.data.id);

        if (!found.ok) {
            return found;
        }

        const origin = found.value;

        const globals = repoRelative(origin.root, globalsFile(origin.root));

        await reshapeRepo(
            {
                root: origin.root,
                paths: ['mandor.yaml', globals, 'workspaces'],
                change: { kind: 'empty-repo' },
            },
            () => emptyRepo(origin.root),
        );
        deps.scriptVariables.clear({ origin: origin.id });
        // The window still shows what it read on opening; it reads again on its own.
        announceImport(origin.root, [{ area: 'repo' }, { area: 'globals' }]);

        return success({});
    } catch (error) {
        return failureOf(error);
    }
}

async function switchTo(deps: OriginHandlerDeps, raw: unknown): Promise<Result<OpenedOrigin>> {
    const request = originSwitchRequestSchema.safeParse(raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    try {
        const found = await storedOriginById(deps.userDataDir, request.data.id);

        if (!found.ok) {
            return found;
        }

        const origin = found.value;

        await ensureOriginCopy(deps.userDataDir, origin);

        // The one main already follows stays as it is: closing it starts its work over.
        if (!isFollowing(origin.root)) {
            await follow(deps, origin);
        }

        await rememberOrigin(deps.userDataDir, origin);
        const opened = await readOrigin(deps, origin.root);

        await keepForNextStart(deps, origin.id);

        return success(opened);
    } catch (error) {
        return failureOf(error);
    }
}

/** What the origin main now follows holds, for the window to open. */
async function readOrigin(deps: OriginHandlerDeps, root: string): Promise<OpenedOrigin> {
    // What a crash left half done is put right before the repo is read.
    await originReady();
    // An origin an older build saved is brought to the current format before it is read.
    await migrateOrigin(root);

    const opened = await loadRepo(root);

    forgetToldFiles(deps.notices);
    reportUnreadable(deps.notices, deps.logger, opened.warnings);

    const workspaces = await listedWorkspaces(root, opened.workspaces);

    return { repo: opened.repo, workspaces };
}

/** Leaves the origin the window worked in and follows this one instead. */
async function follow(deps: OriginHandlerDeps, origin: StoredOrigin): Promise<void> {
    await leaveActiveOrigin();
    followOrigin(deps.userDataDir, deps.logger, origin);
}

/**
 * Written once a switch went well, and held against a quit that comes right after. A write that
 * fails costs the next start only its place: the switch stands.
 */
function keepForNextStart(deps: OriginHandlerDeps, id: string): Promise<void> {
    return trackWrite(writeActiveOrigin(deps.userDataDir, id)).catch((error: unknown) => {
        deps.logger.log('warn', `the origin to reopen could not be kept: ${String(error)}`);
    });
}
