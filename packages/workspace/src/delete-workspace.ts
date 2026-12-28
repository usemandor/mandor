import type { ErrorCode, ListedWorkspace } from '@mandor/ipc';
import { bridge, fireAndForget } from '@mandor/shell';

import { leaveWorkspace } from './leave-workspace.js';
import { workspacesStore } from './workspaces-store.js';

/** Deletes a workspace, takes it off the list and moves the window off it if it stood there. */
export function deleteWorkspace(
    workspace: ListedWorkspace,
    onFailure: (code: ErrorCode) => void,
    onDeleted?: () => void,
): void {
    fireAndForget(
        bridge.workspace.delete({ id: workspace.id }).then((result) => {
            if (!result.ok) {
                onFailure(result.error.code);

                return;
            }

            const kept = workspacesStore
                .getState()
                .workspaces.filter((each) => each.id !== workspace.id);

            workspacesStore.getState().setWorkspaces(kept);
            leaveWorkspace(workspace.id, kept);
            onDeleted?.();
        }),
    );
}
