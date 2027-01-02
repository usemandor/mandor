import { FolderTabKind, ItemTabKind, openFolderTab } from '@mandor/collections';
import { DocPreviewTabKind, DocTabKind, GivenDescription } from '@mandor/docs';
import { ModelTabKind } from '@mandor/models';
import { registerSettingsSurface } from '@mandor/prefs';
import { ChangesTabKind, ConflictsTabKind, OriginsTabKind, switchOriginTo } from '@mandor/repos';
import { EmptyGroup } from '@mandor/shell';
import { UpdatesStatus } from '@mandor/updates';
import { adoptOrigin, WorkspacesTabKind } from '@mandor/workspace';
import { useLayoutEffect } from 'react';

import { HistorySettings, HistoryTabKinds } from '../features/history/index.js';
import {
    GraphqlItemKind,
    GrpcItemKind,
    LooseRequestTabKind,
    openUsedExample,
    RequestDefaultsSettings,
    RequestExampleTabKind,
    RequestItemKind,
    ResponseTabKind,
    useOpenDraft,
} from '../features/requests/index.js';
import { NoTabOpen } from './NoTabOpen.js';
import { openCaller } from './open-caller.js';
import { SyncFolderSections } from './SyncFolderSections.js';

/** A request whose file writes no method is sent as a GET, and its row says so. */
const UNWRITTEN_MARKS = { request: 'GET' };

/**
 * The kinds of tab Mandor Request draws, written out. A request opens onto its own leaf: the item
 * carries its destination inside, and the panel draws it, a GraphQL one as much as one of HTTP;
 * one saved nowhere yet has a tab of its own, born from the add of every strip. The history of
 * the sends is a tab of its own.
 *
 * A group with nothing in it has no kind to ask, so what it says is declared once for the window.
 */
export function SyncTabKinds() {
    const openDraft = useOpenDraft();

    useLayoutEffect(() => {
        return registerSettingsSurface();
    }, []);

    return (
        <>
            <ChangesTabKind />
            <ConflictsTabKind />
            <DocTabKind />
            <DocPreviewTabKind />
            <ModelTabKind
                onOpenExample={openUsedExample}
                onOpenFolder={({ workspaceId, path, section, aside }) =>
                    openFolderTab(workspaceId, path, section, { aside })
                }
                onOpenItem={openCaller}
                unwrittenMarks={UNWRITTEN_MARKS}
            >
                <GivenDescription />
            </ModelTabKind>
            <ResponseTabKind onOpenItem={openCaller} unwrittenMarks={UNWRITTEN_MARKS} />
            <ItemTabKind />
            <FolderTabKind />
            <SyncFolderSections />
            <RequestItemKind />
            <GraphqlItemKind />
            <GrpcItemKind />
            <LooseRequestTabKind />
            <RequestExampleTabKind />
            <HistoryTabKinds onOpenDraft={openDraft} />
            <OriginsTabKind onSwitch={(id) => switchOriginTo(id, { adopt: adoptOrigin })} />
            <WorkspacesTabKind />
            <RequestDefaultsSettings />
            <HistorySettings />
            <UpdatesStatus />
            <EmptyGroup>
                <NoTabOpen />
            </EmptyGroup>
        </>
    );
}
