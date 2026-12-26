import { WorkspaceAuthDialog, WorkspaceAuthItem } from '@mandor/env';
import { ExportWorkspaceItem } from '@mandor/exchange';
import { useMessages } from '@mandor/i18n';
import { WorkspaceListAction, WorkspacePanelAction, WorkspaceSentence } from '@mandor/workspace';

import { HANDSHAKE_SCHEMES } from '../features/connections/index.js';

import { AsyncWorkspaceExportAction } from './AsyncWorkspaceExportAction.js';
import { AsyncWorkspaceImportAction } from './AsyncWorkspaceImportAction.js';

/**
 * What Mandor Realtime adds to the workspaces page, written out: the import that makes a
 * workspace, and the lines of the menu of the open one, with the dialogs those lines ring kept
 * apart because a menu line leaves as it is chosen. The API key travels in a header, the query
 * or the subprotocol of the handshake, and only the schemes the handshake applies are offered.
 */
export function AsyncPanelActions() {
    return (
        <>
            <WorkspaceSentence>
                <AsyncSentence />
            </WorkspaceSentence>
            <WorkspacePanelAction id="auth">
                <WorkspaceAuthItem />
            </WorkspacePanelAction>
            <WorkspacePanelAction id="export">
                <ExportWorkspaceItem />
            </WorkspacePanelAction>
            <WorkspaceListAction id="import">
                <AsyncWorkspaceImportAction />
            </WorkspaceListAction>
            <WorkspaceAuthDialog
                placements={['header', 'query', 'subprotocol']}
                schemes={HANDSHAKE_SCHEMES}
            />
            <AsyncWorkspaceExportAction />
        </>
    );
}

/** What a workspace of this app is made of, as its page says it. */
function AsyncSentence() {
    const messages = useMessages('async');

    return messages('workspacesSentence');
}
