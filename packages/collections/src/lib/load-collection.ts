import { type CollectionPart, type Result, success } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { bridge, createLatestRead } from '@mandor/shell';

import { collectionStore } from '../collection-store.js';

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

/** The tree on screen is the one of the workspace asked for last. */
const ask = createLatestRead();
let reads: Reads | null = null;

/**
 * Puts the tree of a workspace on screen as it is on disk now. Told the paths that changed, it
 * reads their collections and leaves the others alone; it reads them all when told none, or when
 * the tree on screen is of another workspace or lacks one that stands.
 *
 * A read waits for the one before it, and brings all that was asked for meanwhile: a burst of
 * changes, as an import makes, never has two of them reading the same files.
 */
export function loadCollection(workspaceId: string, changed?: readonly string[]): Promise<void> {
    if (reads?.workspaceId !== workspaceId || !reads.isLatest()) {
        reads = { workspaceId, isLatest: ask(), wanted: null, last: Promise.resolve() };
    }

    const own = reads;
    const next = (): Promise<void> => readWanted(own);

    own.wanted = withChanged(own.wanted, changed);
    own.last = own.last.then(next, next);

    return own.last;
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

    const isWhole = wanted === 'whole' || collectionStore.getState().treeOf !== workspaceId;
    const result = isWhole
        ? await bridge.collections.tree({ workspaceId })
        : await readPart(workspaceId, [...wanted]);

    if (own.isLatest()) {
        show(workspaceId, result);
    }
}

function show(workspaceId: string, result: Result<CollectionNode[]>): void {
    const store = collectionStore.getState();

    if (!result.ok) {
        store.setError(result.error.code);

        return;
    }

    store.setNodes(result.value, workspaceId);
}

async function readPart(
    workspaceId: string,
    collections: string[],
): Promise<Result<CollectionNode[]>> {
    const part = await bridge.collections.part({ collections, workspaceId });

    if (!part.ok) {
        return part;
    }

    const nodes = withPart(collectionStore.getState().nodes, part.value);

    return nodes.length === part.value.standing.length
        ? success(nodes)
        : bridge.collections.tree({ workspaceId });
}

/** The collections that stand, in order: as just read, or as they were on screen. */
function withPart(
    onScreen: readonly CollectionNode[],
    { nodes, standing }: CollectionPart,
): CollectionNode[] {
    const known = new Map([...onScreen, ...nodes].map((node) => [node.path, node]));

    return standing.map((path) => known.get(path)).filter((node) => node !== undefined);
}
