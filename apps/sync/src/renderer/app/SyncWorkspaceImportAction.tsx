import { ImportDialogAction } from '@mandor/exchange';

/**
 * Importing a workspace is Sync's door in the list of workspaces: the dialog is shared, the
 * formats are Sync's, and what comes out is a workspace of its own.
 */
export function SyncWorkspaceImportAction() {
    return (
        <ImportDialogAction
            formats={['Mandor', 'Postman', 'Insomnia', 'Bruno']}
            scope="workspace"
        />
    );
}
