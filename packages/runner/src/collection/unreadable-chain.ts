import { type FolderChainLevel, itemParentOf } from '@mandor/schema';
import { readFolderChain, readTextOrNull, workspaceFile } from '@mandor/store-fs';

import type { CollectionRun } from './collection-run.js';
import type { RunTarget } from './run-targets.js';
import type { RunPlace } from './without-root.js';

type Unreadable = CollectionRun['unreadable'][number];

const LEFT_OUT = 'its file could not be read, so its auth, variables and scripts were left out';

/** What the run calls the workspace: it has no place in the collections of its own. */
const WORKSPACE_ID = 'workspace';

function idOf({ place }: FolderChainLevel): string {
    return 'path' in place ? place.path : WORKSPACE_ID;
}

/**
 * The levels above what a run sends whose file it cannot read, each named once: its requests go
 * out without what that file hands down, so the run cannot pass as if they had it.
 */
export async function unreadableAbove(
    { root, workspaceId }: RunPlace,
    targets: readonly RunTarget[],
): Promise<Unreadable[]> {
    const parents = [...new Set(targets.map(({ id }) => itemParentOf(id)))];
    const chains = await Promise.all(
        parents.map((parent) => readFolderChain(root, workspaceId, parent)),
    );
    const broken = new Map(
        chains
            .flat()
            .filter((level) => level.unreadable === true)
            .map((level) => [idOf(level), level.name]),
    );

    // The chain cannot tell a workspace with no file from one with a broken one.
    if ((await readTextOrNull(workspaceFile(root, workspaceId))) === null) {
        broken.delete(WORKSPACE_ID);
    }

    return [...broken].map(([id, name]) => ({ id, name, message: LEFT_OUT }));
}
