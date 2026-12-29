// The two windows share a shape and the pieces it is drawn with today, and are free to stop
// sharing them.
// jscpd:ignore-start
import { revealCollection, WorkspaceCollection } from '@mandor/collections';
import { DocCommands, WorkspaceDocs } from '@mandor/docs';
import { EnvironmentFailures, ManagedEnvironments, ScriptVariableCommands } from '@mandor/env';
import { ExchangeCards } from '@mandor/exchange';
import { WorkspaceModels } from '@mandor/models';
import { NoticeToasts, openSettings, SettingsDialog } from '@mandor/prefs';
import {
    ConflictToasts,
    openOriginsTab,
    OriginFailureToast,
    switchOriginTo,
    useOriginBoot,
} from '@mandor/repos';
import {
    CommandPalette,
    ConsoleDock,
    fireAndForget,
    GroupGrid,
    OriginSwitching,
    UnsavedChangesDialog,
    NoticeCenterItem,
    NoticeFeed,
    Sidebar,
    SidebarResizer,
    StatusLine,
    TextMenu,
    useMenuEditSteps,
    useMenuLanguage,
    useMenuSettings,
    useShellStore,
    useShortcuts,
    useWindowReady,
    WorkspacePins,
} from '@mandor/shell';
import { AppBody, AppShell, SidePanel, StatusBar, TooltipProvider, Workbench } from '@mandor/ui';
import { adoptOrigin, openNewWorkspace, openWorkspacesTab } from '@mandor/workspace';

import { SyncPanelActions } from './SyncPanelActions.js';
import { SyncSidebarSections } from './SyncSidebarSections.js';
import { SyncTabKinds } from './SyncTabKinds.js';
import { SyncTitleBar } from './SyncTitleBar.js';

/**
 * The window of Mandor Request, written out: the rows of the shell, and inside each row the piece
 * of this app that fills it.
 *
 * It is a tree and not a set of slots handed to a frame. The environment of the workspace is
 * chosen in the title bar, beside the origin: the strip of tabs holds only tabs.
 */
export function SyncApp() {
    const sidebarWidth = useShellStore((state) => state.panels.sidebarWidth);

    useOriginBoot(adoptOrigin);
    useShortcuts();
    useMenuLanguage();
    useMenuEditSteps();
    useMenuSettings();
    useWindowReady();

    return (
        <TooltipProvider>
            <NoticeToasts>
                <SyncTabKinds />
                <SyncSidebarSections />
                <SyncPanelActions />
                <ConflictToasts />
                <OriginFailureToast />
                <NoticeFeed />
                <NoticeCenterItem />
                <DocCommands />
                <ManagedEnvironments />
                <ScriptVariableCommands />
                <EnvironmentFailures />
                <WorkspaceCollection />
                <WorkspaceDocs />
                <WorkspaceModels />
                <WorkspacePins />
                <AppShell>
                    <SyncTitleBar
                        onManageOrigins={openOriginsTab}
                        onManageWorkspaces={openWorkspacesTab}
                        onOpenSettings={() => {
                            openSettings();
                        }}
                        onSwitchOrigin={(id) => {
                            fireAndForget(switchOriginTo(id, { adopt: adoptOrigin }));
                        }}
                    />
                    <AppBody>
                        <SidePanel width={sidebarWidth}>
                            <Sidebar />
                        </SidePanel>
                        <SidebarResizer />
                        <Workbench>
                            <ConsoleDock>
                                <GroupGrid />
                            </ConsoleDock>
                        </Workbench>
                    </AppBody>
                    <StatusBar>
                        <StatusLine />
                    </StatusBar>
                </AppShell>
                <ExchangeCards onReveal={revealCollection} onWorkspaceLanded={openNewWorkspace} />
                <OriginSwitching />
                <UnsavedChangesDialog />
                <CommandPalette />
                <TextMenu />
                <SettingsDialog />
            </NoticeToasts>
        </TooltipProvider>
    );
}
// jscpd:ignore-end
