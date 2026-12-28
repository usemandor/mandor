import { lastChange } from '@mandor/git';
import type { ListedWorkspace } from '@mandor/ipc';
import type { Workspace } from '@mandor/schema';
import { countWorkspaceContents, inTurn } from '@mandor/store-fs';

/** A workspace with what the list tells about it, which the repo file does not hold. */
/** One that cannot be counted stays in the list, and says nothing of what it holds. */
function contentsOf(root: string, workspaceId: string): Promise<ListedWorkspace['contents']> {
    return countWorkspaceContents(root, workspaceId).catch(() => null);
}

async function described(root: string, workspace: Workspace): Promise<ListedWorkspace> {
    const [contents, modifiedAt] = await Promise.all([
        contentsOf(root, workspace.id),
        // The date comes from the history git keeps, in the shape git paths speak.
        lastChange(root, `workspaces/${workspace.id}`),
    ]);

    return { ...workspace, contents, modifiedAt };
}

/** A workspace just made: the disk holds it and its commit follows, so it changed now. */
export async function madeWorkspace(root: string, workspace: Workspace): Promise<ListedWorkspace> {
    const contents = await contentsOf(root, workspace.id);

    return { ...workspace, contents, modifiedAt: new Date().toISOString() };
}

/** Read in the turn of the repo: what the tree owes may still be being committed there. */
export function listedWorkspaces(
    root: string,
    workspaces: readonly Workspace[],
): Promise<ListedWorkspace[]> {
    return inTurn(root, () =>
        Promise.all(workspaces.map((workspace) => described(root, workspace))),
    );
}
