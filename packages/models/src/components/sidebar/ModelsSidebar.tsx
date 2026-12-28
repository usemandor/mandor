import { useShellStore } from '@mandor/shell';
import { useStore } from 'zustand';

import { modelsStore } from '../../models-store.js';
import { ModelTree } from './ModelTree.js';

/** The models of the open workspace and their folders. With none, the section is its header. */
export function ModelsSidebar() {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const empty = useStore(modelsStore, (state) => state.nodes.length === 0);

    if (workspaceId === null || empty) {
        return null;
    }

    return (
        <div className="flex flex-col" data-part="models">
            <ModelTree workspaceId={workspaceId} />
        </div>
    );
}
