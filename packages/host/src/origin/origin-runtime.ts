import type { NetworkAccess } from '@mandor/git';
import { CHANNELS } from '@mandor/ipc';
import type { ChangedEntity, OriginKind, OriginSyncState } from '@mandor/schema';
import {
    entityOfPath,
    type RepoWatcher,
    type StoredOrigin,
    watchRepo,
    inTurn,
    recoverStages,
} from '@mandor/store-fs';

import { pushToWindow, type PushTarget } from '../ipc/push-to-window.js';
import type { Logger } from '../log/create-logger.js';
import { onConflictRecorded, onConflictsChanged } from '../repo/conflict-events.js';
import { forgetTexts } from '../repo/known-texts.js';
import { forgetLandings } from '../repo/landed-folders.js';
import { commitLeftovers, sweepLeftovers } from '../repo/leftovers.js';
import { nameOnDisk } from '../repo/name-on-disk.js';
import { followOutsideChanges } from '../repo/outside-changes.js';
import { recoverOrigin } from '../repo/recover-origin.js';
import type { SecretsHome } from '../repo/outside-secrets.js';
import { stepDepsOf } from '../sync/step-deps.js';
import { startSyncLoop, type SyncLoop } from '../sync/sync-loop.js';
import { onSyncStateChanged, syncStateOf } from '../sync/sync-state.js';
import { syncStep } from '../sync/sync-step.js';
import { tracedStep } from '../sync/traced-step.js';

type Running = {
    root: string;
    watcher: RepoWatcher;
    loop: SyncLoop | null;
    /** Once the repo can be read: put right, and no value typed into a secret left in a file. */
    ready: Promise<void>;
};

/**
 * The origin the runtime follows: where it lives, its id, which names its secrets, and the user
 * data of the app, where a value of a secret written into a file by hand is kept instead.
 */
export type RuntimeOrigin = Pick<StoredOrigin, 'root' | 'id'> & { userDataDir: string };

/** What the origin needs to be followed against its remote: what kind it is and how to reach it. */
export type OriginSync = {
    name: string;
    kind: OriginKind;
    access: () => Promise<NetworkAccess>;
};

let running: Running | null = null;

/** What every origin opened asked of its repo, settled: it never rejects, and outlives a close. */
let opening: Promise<void> = Promise.resolve();
let window: PushTarget | null = null;
/** Whether that window can be looked at; with none bound there is no telling, so it can. */
let seen = alwaysSeen;

function alwaysSeen(): boolean {
    return true;
}

/**
 * Hands the runtime the window it speaks to. Until there is one, what the disk says is heard
 * and dropped; once there is, the window hears the files that changed under it and the clashes
 * that were kept. Answers how to take the window back.
 */
export function bindRuntimeWindow(
    target: PushTarget,
    isSeen: () => boolean = alwaysSeen,
): () => void {
    window = target;
    seen = isSeen;

    const stopClashes = onConflictRecorded((root, path) => {
        const entity = entityOfPath(path);

        // A step of an origin left behind can still be running: what it keeps is not for the
        // window of the next one, now or once the name has been read.
        if (entity === null || running?.root !== root) {
            return;
        }

        // The name is read as the clash is announced: the window never gets a path to name it by.
        void nameOnDisk(root, path).then((name) => {
            if (running?.root === root && window === target) {
                pushToWindow(target, CHANNELS.conflictRecorded, { entity, name });
            }
        });
    });

    const stopList = onConflictsChanged((root) => {
        if (running?.root === root && window === target) {
            pushToWindow(target, CHANNELS.conflictChanged, {});
        }
    });

    const stopState = onSyncStateChanged((root, state) => {
        if (running?.root === root && window === target) {
            pushToWindow(target, CHANNELS.originStateChanged, state);
        }
    });

    return () => {
        stopClashes();
        stopList();
        stopState();

        if (window === target) {
            window = null;
            seen = alwaysSeen;
        }
    };
}

/** Tells the window that entities changed on disk under it. */
function pushChanges(changes: ChangedEntity[]): void {
    if (window !== null) {
        pushToWindow(window, CHANNELS.repoChanged, { changes });
    }
}

/**
 * Tells the window that main, or a step, changed entities of the origin on screen: an import, an
 * emptying, the answer to a clash, what the origin brought. Of another origin it says nothing.
 */
export function announceImport(root: string, changes: ChangedEntity[]): void {
    if (running?.root === root) {
        pushChanges(changes);
    }
}

/** Tells the window that another process changed the list of origins of this machine. */
export function announceOrigins(): void {
    pushChanges([{ area: 'origins' }]);
}

/**
 * Starts what the open origin needs alive while the window works in it: the watcher of its
 * files and, when it is told how to reach its remote, the loop that keeps the two in step. The
 * origin before it, if any, is closed first, so there is never more than one.
 */
export function openOriginRuntime(origin: RuntimeOrigin, logger: Logger, sync?: OriginSync): void {
    closeOriginRuntime();

    const { root } = origin;
    const home: SecretsHome = { userDataDir: origin.userDataDir, repo: origin.id };

    // Taken first, so its turns come before any other.
    const ready = readyRepo(root, home, logger);

    const opened: Running = { root, ready, watcher: watchOrigin(root, home, logger), loop: null };

    running = opened;

    // Behind everyone's back: what the tree owes the history is committed while the window works.
    const history = ready
        .then(() => commitLeftovers(root, () => running !== opened))
        .catch((error: unknown) => {
            logger.log('warn', `what the tree held at opening was not committed: ${String(error)}`);
        });

    opening = Promise.all([opening, history]).then(() => undefined);

    const follows = history.then(() => running === opened);

    // After `running` is set: the loop says its first state at once, and the window hears it.
    opened.loop =
        sync === undefined
            ? null
            : loopOf({ root, kind: sync.kind, name: sync.name }, sync, follows, logger);
}

/**
 * The watcher of the files of the origin. A system that refuses it does not keep the origin shut:
 * what changes outside is then read the next time the window asks for it.
 */
function watchOrigin(root: string, home: SecretsHome, logger: Logger): RepoWatcher {
    return watchRepo(
        root,
        (changes) => {
            // A batch that could not be followed leaves the window on what it had: worth a line
            // in the log, not a fault of the process.
            void followOutsideChanges(
                root,
                changes,
                (entities) => {
                    announceImport(root, entities);
                },
                home,
            ).catch((error: unknown) => {
                logger.log(
                    'warn',
                    `an edit made outside the app was not followed: ${String(error)}`,
                );
            });
        },
        undefined,
        (error) => {
            logger.log('warn', `changes made outside the app will not be seen: ${String(error)}`);
        },
    );
}

/** The origins whose cut imports were undone: a stage made in one since is of this run. */
const undoneImports = new Set<string>();

/** Undoes what an earlier run left half landed, the first time an origin opens. */
function undoCutImports(root: string): Promise<void> {
    if (undoneImports.has(root)) {
        return Promise.resolve();
    }

    undoneImports.add(root);

    return inTurn(root, () => recoverStages(root));
}

/**
 * What opening asks of the repo before anyone reads it: a crash can leave it half merged or
 * locked, a pulled change can take the private directory out of its ignore rule, and a value
 * typed into a secret by hand has to leave its file before anything commits it. Both ask for
 * their turn at once, so whatever writes next finds the tree already looked at. A failure is a
 * line in the log, never a fault of the origin.
 */
function readyRepo(root: string, home: SecretsHome, logger: Logger): Promise<void> {
    const recovered = recoverOrigin(root).catch((error: unknown) => {
        logger.log('warn', `the repo could not be put right at opening: ${String(error)}`);
    });
    // In its turn before the tree is looked at: a half landed import is not what it owes.
    const undone = undoCutImports(root).catch((error: unknown) => {
        logger.log('warn', `a half landed import could not be undone: ${String(error)}`);
    });
    const swept = sweepLeftovers(root, home).catch((error: unknown) => {
        logger.log('warn', `what the tree held at opening was not looked at: ${String(error)}`);
    });

    return Promise.all([recovered, undone, swept]).then(() => undefined);
}

/**
 * Once what every origin started as it opened is done, closed or not. Whoever takes a directory
 * away waits for it first: git may still be running there.
 */
export function openingSettled(): Promise<void> {
    return opening;
}

/** Once the open origin can be read, long before what it owes its history is committed. */
export function originReady(): Promise<void> {
    return running?.ready ?? Promise.resolve();
}

/** Whether the repo at `root` is the one already followed. */
export function isFollowing(root: string): boolean {
    return running?.root === root;
}

function loopOf(
    origin: Pick<StoredOrigin, 'root' | 'kind' | 'name'>,
    sync: OriginSync,
    follows: Promise<boolean>,
    logger: Logger,
): SyncLoop {
    const deps = stepDepsOf(origin, sync.access, (changes) => {
        announceImport(origin.root, changes);
    });

    // Nothing is brought over, or sent from, a tree whose history is half written.
    const step = tracedStep(
        async () => ((await follows) ? syncStep(origin, deps) : 'clean'),
        logger,
    );

    return startSyncLoop(origin, step, undefined, () => seen());
}

/** Asks the loop of the open origin for a step: the window took the focus, or a clash was answered. */
export function requestSync(): void {
    running?.loop?.request();
}

/** Where the open origin stands against its remote, or nothing when no loop follows it. */
export function openSyncState(): OriginSyncState | null {
    return running === null ? null : syncStateOf(running.root);
}

/** Stops the watcher of the origin the window leaves and forgets what the window believed. */
export function closeOriginRuntime(): void {
    if (running === null) {
        return;
    }

    running.watcher.dispose();
    running.loop?.dispose();
    forgetTexts(running.root);
    forgetLandings(running.root);
    running = null;
}
