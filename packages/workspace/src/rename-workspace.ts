import type { ErrorCode, ListedWorkspace } from '@mandor/ipc';
import { bridge, fireAndForget } from '@mandor/shell';

import { workspacesStore } from './workspaces-store.js';

/** Writes a new name, and shows it once it is written; the name it already has asks nothing. */
export function renameWorkspace(
    workspace: ListedWorkspace,
    name: string,
    onFailure: (code: ErrorCode) => void,
): void {
    if (name === workspace.name) {
        return;
    }

    fireAndForget(
        bridge.workspace.rename({ id: workspace.id, name }).then((result) => {
            if (result.ok) {
                workspacesStore.getState().upsertWorkspace({ ...workspace, ...result.value });
            } else {
                onFailure(result.error.code);
            }
        }),
    );
}
