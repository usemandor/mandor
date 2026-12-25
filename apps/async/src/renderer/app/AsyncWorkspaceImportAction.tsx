import { ImportDialogAction } from '@mandor/exchange';

/**
 * Importing a workspace is Async's door in the list of workspaces: the dialog is shared, the
 * format is Async's, and what comes out is a workspace of its own.
 */
export function AsyncWorkspaceImportAction() {
    return <ImportDialogAction formats={['Mandor']} scope="workspace" />;
}
