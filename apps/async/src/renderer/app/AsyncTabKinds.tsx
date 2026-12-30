import { FolderTabKind, ItemTabKind, openFolderTab, openItem } from '@mandor/collections';
import { DocPreviewTabKind, DocTabKind, GivenDescription } from '@mandor/docs';
import { ModelTabKind } from '@mandor/models';
import { registerSettingsSurface } from '@mandor/prefs';
import { ChangesTabKind, ConflictsTabKind, OriginsTabKind } from '@mandor/repos';
import { EmptyGroup } from '@mandor/shell';
import { UpdatesStatus } from '@mandor/updates';
import { WorkspacesTabKind } from '@mandor/workspace';
import { useLayoutEffect } from 'react';

import { ActivitySettings } from '../activity/ActivitySettings.js';
import {
    ConnectionDefaultsSettings,
    ConnectionTabKind,
    NoConnectionOpen,
} from '../features/connections/index.js';
import { MessageItemKinds, registerMessageSchemas } from '../features/messages/index.js';
import { OperationItemKind } from '../features/operations/index.js';
import { openUsedConnection } from './open-used-connection.js';
import { switchAsyncOriginTo } from './switch-origin.js';
import { AsyncFolderSections } from './AsyncFolderSections.js';
import { AsyncImportAction } from './AsyncImportAction.js';

/**
 * The kinds of tab Mandor Realtime draws, written out. The item kind draws whatever the leaves
 * know, so the leaves of Async are declared with it, before any tab is restored.
 */
export function AsyncTabKinds() {
    useLayoutEffect(() => {
        const stops = [registerMessageSchemas(), registerSettingsSurface()];

        return () => {
            for (const stop of stops) {
                stop();
            }
        };
    }, []);

    return (
        <>
            <ConnectionTabKind />
            <ChangesTabKind />
            <ConflictsTabKind />
            <DocTabKind />
            <DocPreviewTabKind />
            <ModelTabKind
                onOpenConnection={openUsedConnection}
                onOpenFolder={({ workspaceId, path, section, aside }) =>
                    openFolderTab(workspaceId, path, section, { aside })
                }
                onOpenItem={({ workspaceId, path, ...options }) =>
                    openItem(workspaceId, path, options)
                }
            >
                <GivenDescription />
            </ModelTabKind>
            <ItemTabKind />
            <FolderTabKind />
            <AsyncFolderSections />
            <MessageItemKinds />
            <OperationItemKind />
            <OriginsTabKind onSwitch={switchAsyncOriginTo} />
            <WorkspacesTabKind />
            <ConnectionDefaultsSettings />
            <ActivitySettings />
            <UpdatesStatus />
            <EmptyGroup>
                <NoConnectionOpen>
                    <AsyncImportAction place="empty" />
                </NoConnectionOpen>
            </EmptyGroup>
        </>
    );
}
