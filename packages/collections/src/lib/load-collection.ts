import { type Result, success } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { bridge, createLatestWorkspaceRead, standingFolders } from '@mandor/shell';

import { collectionStore } from '../collection-store.js';
import { changeCollectionFolders } from './collection-folders.js';
import { followMovedNodes } from './follow-moved-nodes.js';
import { groupPaths } from './group-nodes.js';

/** What a read brings: the collections named, or the whole tree. */
type Wanted = ReadonlySet<string> | 'whole';

/** The reads of one workspace, one after another. */
type Reads = {
    workspaceId: string;
    isLatest: () => boolean;
    /** What was asked for since the last one started, which the next one brings together. */
    wanted: Wanted | null;
    last: Promise<void>;
};

/** The tree on screen is the one of the open workspace, as it was asked for last. */
const ask = createLatestWorkspaceRead();

/** Those of each workspace asked for: one that is not on screen takes no turn from the one that is. */
const reads = new Map<string, Reads>();

/**
 * Puts the tree of a workspace on screen as it is on disk now. Told the paths that changed, it
 * keeps the collections on screen they are not in and reads the rest, which may be one nobody
 * told it of; told none, or with the tree of another workspace on screen, it reads them all.
 *
 * A read waits for the one before it, and brings all that was asked for meanwhile: a burst of
 * changes, as an import makes, never has two of them reading the same files.
 */
export function loadCollection(workspaceId: string, changed?: readonly string[]): Promise<void> {
    const own = readsOf(workspaceId);
    const next = (): Promise<void> => readWanted(own);

    own.wanted = withChanged(own.wanted, changed);
    own.last = own.last.then(next, next);

    return own.last;
}

function readsOf(workspaceId: string): Reads {
    const under = reads.get(workspaceId);

    if (under?.isLatest() === true) {
        return under;
    }

    const fresh = {
        workspaceId,
        isLatest: ask(workspaceId),
        wanted: null,
        last: Promise.resolve(),
    };

    reads.set(workspaceId, fresh);

    return fresh;
}

function withChanged(wanted: Wanted | null, changed: readonly string[] | undefined): Wanted {
    if (changed === undefined || wanted === 'whole') {
        return 'whole';
    }

    // The empty path is the file that arranges them, which every read brings.
    const collections = changed
        .map((path) => path.split('/', 1).join(''))
        .filter((name) => name !== '');

    return new Set([...(wanted ?? []), ...collections]);
}

async function readWanted(own: Reads): Promise<void> {
    const { wanted, workspaceId } = own;

    if (wanted === null || !own.isLatest()) {
        return;
    }

    own.wanted = null;
    collectionStore.getState().setReading(true);

    try {
        const isWhole = wanted === 'whole' || collectionStore.getState().treeOf !== workspaceId;
        const result = isWhole
            ? await bridge.collections.tree({ workspaceId })
            : await readPart(workspaceId, wanted);

        if (own.isLatest()) {
            show(workspaceId, result);
        }
    } finally {
        restIfDone(own);
    }
}

/** Another workspace that is being read by now, or a read asked for meanwhile, goes on. */
function restIfDone({ isLatest, wanted }: Reads): void {
    if (isLatest() && wanted === null) {
        collectionStore.getState().setReading(false);
    }
}

function show(workspaceId: string, result: Result<CollectionNode[]>): void {
    const store = collectionStore.getState();

    if (!result.ok) {
        store.setError(result.error.code);

        return;
    }

    const before = store.treeOf === workspaceId ? store.read : [];

    store.setNodes(result.value, workspaceId);
    followMovedNodes(workspaceId, before, result.value);
    forgetGone(workspaceId, result.value);
}

/**
 * The folders left open that the tree no longer holds are forgotten. With a change still on its
 * way, what disk says is behind what the person did, so nothing is forgotten until a later read.
 */
function forgetGone(workspaceId: string, nodes: readonly CollectionNode[]): void {
    if (collectionStore.getState().pending.length === 0) {
        changeCollectionFolders(workspaceId, (open) => standingFolders(open, groupPaths(nodes)));
    }
}

/** What was not told changed stays as it is on screen when main answers, where it now stands. */
async function readPart(
    workspaceId: string,
    changed: ReadonlySet<string>,
): Promise<Result<CollectionNode[]>> {
    // What is read is merged with what was read: what only waits for main is drawn over it.
    const held = collectionStore.getState().read;
    const kept = held.map(({ path }) => path).filter((path) => !changed.has(path));
    const part = await bridge.collections.part({ kept, workspaceId });

    if (!part.ok) {
        return part;
    }

    const { nodes, standing } = part.value;
    const onScreen = [...held, ...collectionStore.getState().read, ...nodes];
    const known = new Map(onScreen.map((node) => [node.path, node]));

    return success(standing.map((path) => known.get(path)).filter((node) => node !== undefined));
}
