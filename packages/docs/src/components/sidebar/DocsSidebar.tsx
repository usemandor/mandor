import { useShellStore } from '@mandor/shell';
import { useStore } from 'zustand';

import { docsStore } from '../../docs-store.js';
import { DocTree } from './DocTree.js';

/**
 * The docs of the open workspace and their folders, in the order they are read. It reads nothing:
 * folding the section unmounts this body, so the read lives with the window in `WorkspaceDocs`.
 *
 * An empty folder of docs draws nothing: the section is then only its header, whose add actions
 * are the way to fill it.
 */
export function DocsSidebar() {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const empty = useStore(docsStore, (state) => state.nodes.length === 0);

    if (workspaceId === null || empty) {
        return null;
    }

    return (
        <div className="flex flex-col" data-part="docs">
            <DocTree workspaceId={workspaceId} />
        </div>
    );
}
