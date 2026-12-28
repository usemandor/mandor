import type { ListedWorkspace } from '@mandor/ipc';
import { useFailureToast, useShellStore, useDeletedTitle, useUndoToast } from '@mandor/shell';
import { Page } from '@mandor/ui';
import { useEffect, useState, type ComponentProps } from 'react';
import { useStore } from 'zustand';

import { deleteWorkspace } from '../../delete-workspace.js';
import { reloadWorkspacesSoon } from '../../reload-workspaces.js';
import { selectWorkspaces } from '../../selectors.js';
import { workspacesStore } from '../../workspaces-store.js';
import { NewWorkspaceDialog } from '../dialog/NewWorkspaceDialog.js';
import { WorkspaceDeleteDialog } from '../dialog/WorkspaceDeleteDialog.js';
import { WorkspaceHeader } from './WorkspaceHeader.js';
import { WorkspaceListing } from './WorkspaceListing.js';

/**
 * The workspaces of the active origin as a page: a head that says what it is, with the actions on
 * it, and the workspaces below, as a list or as cards.
 */
export function WorkspacePanel() {
    const notifyFailure = useFailureToast();
    const deletedTitle = useDeletedTitle();
    const tellDeleted = useUndoToast();
    const workspaces = useStore(workspacesStore, selectWorkspaces);
    const activeOriginId = useShellStore((state) => state.activeOriginId);
    const setActiveWorkspace = useShellStore((state) => state.setActiveWorkspace);
    const [creating, setCreating] = useState(false);
    const [deleting, setDeleting] = useState<ListedWorkspace | null>(null);
    const canCreate = activeOriginId !== null;
    const openCreation = (): void => {
        setCreating(true);
    };

    // What each one holds and when it changed is read again as the page is shown: what the window
    // wrote itself announces nothing.
    useEffect(() => {
        reloadWorkspacesSoon();
    }, []);

    return (
        <Page aria-labelledby="workspaces-heading">
            <WorkspaceHeader canCreate={canCreate} onNew={openCreation} />
            {/* Between letting go of one origin and adopting the next there is none, and the
                workspaces of the one being replaced are not this window's to offer. */}
            <WorkspaceListing
                canCreate={canCreate}
                onCreate={openCreation}
                onDelete={setDeleting}
                workspaces={canCreate ? workspaces : []}
            />
            <CreatingDialog
                creating={creating}
                onClose={() => {
                    setCreating(false);
                }}
                onCreated={(fresh) => {
                    setCreating(false);
                    workspacesStore.getState().upsertWorkspace(fresh);
                    setActiveWorkspace(fresh.id);
                }}
            />
            <WorkspaceDeleteDialog
                onCancel={() => {
                    setDeleting(null);
                }}
                onConfirm={(workspace) => {
                    setDeleting(null);
                    deleteWorkspace(workspace, notifyFailure, () => {
                        tellDeleted({
                            title: deletedTitle([workspace.name]),
                            things: [{ area: 'workspace', workspaceId: workspace.id }],
                        });
                    });
                }}
                workspace={deleting}
            />
        </Page>
    );
}

type CreatingDialogProps = ComponentProps<typeof NewWorkspaceDialog> & { creating: boolean };

function CreatingDialog({ creating, onClose, onCreated }: CreatingDialogProps) {
    if (!creating) {
        return null;
    }

    return <NewWorkspaceDialog onClose={onClose} onCreated={onCreated} />;
}
