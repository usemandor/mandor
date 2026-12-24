import { WorkspaceAuthDialog, WorkspaceAuthItem } from '@mandor/env';
import { ExportWorkspaceItem } from '@mandor/exchange';
import { WorkspaceListAction, WorkspacePanelAction } from '@mandor/workspace';

import { SyncWorkspaceExportAction } from './SyncWorkspaceExportAction.js';
import { SyncWorkspaceImportAction } from './SyncWorkspaceImportAction.js';

/**
 * What Mandor Request adds to the workspaces page, written out: the import that makes a
 * workspace, and the lines of the menu of the open one, with the dialogs those lines ring kept
 * apart because a menu line leaves as it is chosen. The API key travels in a header, the query
 * or a cookie: there is no handshake here.
 */
export function SyncPanelActions() {
    return (
        <>
            <WorkspacePanelAction id="auth">
                <WorkspaceAuthItem />
            </WorkspacePanelAction>
            <WorkspacePanelAction id="export">
                <ExportWorkspaceItem />
            </WorkspacePanelAction>
            <WorkspaceListAction id="import">
                <SyncWorkspaceImportAction />
            </WorkspaceListAction>
            <WorkspaceAuthDialog placements={['header', 'query', 'cookie']} />
            <SyncWorkspaceExportAction />
        </>
    );
}
