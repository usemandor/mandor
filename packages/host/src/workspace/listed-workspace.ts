import { lastChange } from '@mandor/git';
import type { ListedWorkspace } from '@mandor/ipc';
import type { Workspace } from '@mandor/schema';
import { countWorkspaceContents, inTurn } from '@mandor/store-fs';

/** A workspace with what the list tells about it, which the repo file does not hold. */
async function described(root: string, workspace: Workspace): Promise<ListedWorkspace> {
    const [contents, modifiedAt] = await Promise.all([
        // One that cannot be counted stays in the list, and says nothing of what it holds.
        countWorkspaceContents(root, workspace.id).catch(() => null),
        // The date comes from the history git keeps, in the shape git paths speak.
        lastChange(root, `workspaces/${workspace.id}`),
    ]);

    return { ...workspace, contents, modifiedAt };
}

/** Read in the turn of the repo: what the tree owes may still be being committed there. */
export function listedWorkspace(root: string, workspace: Workspace): Promise<ListedWorkspace> {
    return inTurn(root, () => described(root, workspace));
}

export function listedWorkspaces(
    root: string,
    workspaces: readonly Workspace[],
): Promise<ListedWorkspace[]> {
    return inTurn(root, () =>
        Promise.all(workspaces.map((workspace) => described(root, workspace))),
    );
}
