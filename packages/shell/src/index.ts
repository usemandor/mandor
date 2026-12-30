export { AppIcon } from './components/title-bar/AppIcon.js';
export { AppMenuButton } from './components/title-bar/AppMenuButton.js';
export { CommandCenter } from './components/title-bar/CommandCenter.js';
export { CommandPalette } from './components/command-palette/CommandPalette.js';
export { GroupGrid } from './components/group-grid/GroupGrid.js';
export { OriginSwitching } from './components/overlay/OriginSwitching.js';
export { UnsavedChangesDialog } from './components/overlay/UnsavedChangesDialog.js';
export { Sidebar } from './components/sidebar/Sidebar.js';
export { SidebarResizer } from './components/sidebar/SidebarResizer.js';
export { StatusLine } from './components/status-line/StatusLine.js';
export { ConsoleDock } from './components/console/ConsoleDock.js';
export { consoleWritesOf, type ConsoleWrite } from './console/console-entries.js';
export { consoleStore, showConsole, writeConsole } from './console/console-store.js';
export { WindowControls } from './components/title-bar/WindowControls.js';

/** The one reading of the bridge in the renderer: the core every app exposes. */
export { bridge } from './bridge.js';
export { fireAndForget } from './fire-and-forget.js';
export { CommandAction } from './components/command/CommandAction.js';
export { StartPage } from './components/start/StartPage.js';
export { FaultBoundary } from './components/fault/FaultBoundary.js';
export { IncomingMessageMark } from './components/message/IncomingMessageMark.js';
export { rootErrorOptions, watchRendererFaults } from './fault/root-error-options.js';
export {
    availableCommands,
    registerCommand,
    registeredCommands,
    type Command,
} from './command/command-registry.js';
export { registerShellCommands } from './command/register-shell-commands.js';
export { registerSurface, windowSurface } from './command/window-surface.js';
export { originName } from './origin-name.js';
export { dropOriginState, onOriginLeft, scopeToOrigin } from './origin/origin-scope.js';
export { paneLayoutStore, togglePaneLayout, type PaneLayout } from './pane-layout/pane-layout.js';
export { matchesFilter } from './page-view/matches-filter.js';
export {
    pageViewStore,
    setPageShape,
    setWorkspaceOrder,
    type PageKey,
    type WorkspaceOrder,
} from './page-view/page-view.js';
export type { SearchEntry, SearchField, WorkspaceEntries } from './search/search-entry.js';
export { useMenuEditSteps } from './hooks/useMenuEditSteps.js';
export { useMenuLanguage } from './hooks/useMenuLanguage.js';
export { useMenuSettings } from './hooks/useMenuSettings.js';
export { usePaneDirection } from './hooks/usePaneDirection.js';
export { usePaneLayout } from './hooks/usePaneLayout.js';
export { useWindowReady } from './hooks/useWindowReady.js';
export { useFollowedResource } from './hooks/useFollowedResource.js';
export { useEditorArrival } from './hooks/useEditorArrival.js';
export { useTabResource } from './hooks/useTabResource.js';
export {
    askArrival,
    takeArrival,
    useArrival,
    type Arrival,
    type ArrivalPart,
} from './arrival/arrival.js';
export { useRecalledSection } from './hooks/useRecalledSection.js';
export { useResourceSection } from './hooks/useResourceSection.js';
export { useFoldedSections } from './hooks/useFoldedSections.js';
export { useShellStore } from './hooks/useShellStore.js';
export { useSplit } from './hooks/useSplit.js';
export { useUnfoldSection } from './hooks/useUnfoldSection.js';
export { useCopyText } from './hooks/useCopyText.js';
export { useMarkedCopy } from './hooks/useMarkedCopy.js';
export { useFailureToast } from './hooks/useFailureToast.js';
export { useDeletedTitle } from './hooks/useDeletedTitle.js';
export { useGoBack, type WayBack } from './hooks/useGoBack.js';
export { useUndoToast, type Removal } from './hooks/useUndoToast.js';
export { PinMark } from './components/pins/PinMark.js';
export { WorkspacePins } from './components/pins/WorkspacePins.js';
export { PinMenuItem } from './components/pins/PinMenuItem.js';
export { usePinnedKeys } from './hooks/usePinnedKeys.js';
export { pinsStore } from './pins/pins-store.js';
export { reloadPins } from './pins/load-pins.js';
export { createPinnedOrder } from './tree/pinned-order.js';
export { useRepoChanged } from './hooks/useRepoChanged.js';
export { listenRepoChanges } from './repo/repo-change-feed.js';
export { useShortcuts } from './hooks/useShortcuts.js';
export { movedResource } from './resource/resource-move.js';
export { registerResourceMove } from './resource/resource-move-registry.js';
export { syncNoticeOf, type SyncNotice } from './sync-notice.js';
export { createAheadQueue, type AheadQueue } from './writes/ahead-queue.js';
export {
    createPendingWrites,
    settlePendingWrites,
    settleTypedWrites,
} from './writes/pending-writes.js';
export {
    aheadRows,
    drawnRows,
    rowAdded,
    rowGone,
    rowPatched,
    type AheadRows,
    type RowChange,
} from './writes/row-changes.js';
export { writeAhead, type AheadList, type AheadStep } from './writes/write-ahead.js';
export { followingMoves } from './writes/kept-moves.js';
export { followWrite, onceOnDisk } from './writes/once-on-disk.js';
export { createLatestRead } from './repo/latest-read.js';
export { createLatestReadPerKey } from './repo/latest-read-per-key.js';
export { createLandedRead, createLatestWorkspaceRead } from './repo/latest-workspace-read.js';
export { otherWorkspaceIsOpen } from './workspace/other-workspace-is-open.js';
export { forgetScripts, onScriptsForgotten } from './script/forget-scripts.js';
export { onApprovalsChange, trustWorkspace } from './script/trust-workspace.js';
export { saveOnClose } from './writes/save-on-close.js';
export { selectConflictFor, selectConflicts } from './conflicts.slice.js';
export { CONFLICTS_TAB_KIND, openConflicts } from './conflict/open-conflicts.js';
export { CHANGES_TAB_KIND, openChanges } from './changes/open-changes.js';
export { ConflictMenuItem } from './components/conflict/ConflictMenuItem.js';
export { EntityConflictMark } from './components/conflict/EntityConflictMark.js';
export {
    selectActiveGroup,
    selectActiveTabId,
    selectFrontResource,
    selectFrontTab,
    selectGroupOfTab,
    selectOpenResources,
    selectResourceOfTab,
    selectSection,
    selectTabShown,
    selectTabs,
} from './selectors.js';
export { shellStore, type ShellStore } from './shell-store.js';
export { allResources, takenTabIds } from './workspace/parked-layouts.js';
export { revealInSidebar } from './sidebar/reveal-in-sidebar.js';
export { DEFAULT_SHORTCUTS } from './shortcut/default-shortcuts.js';
export { isApplePlatform } from './shortcut/apple-platform.js';
export { shortcutLabel } from './shortcut/shortcut-label.js';
export { TextMenu } from './components/text-menu/TextMenu.js';
export { SidebarSection } from './components/sidebar/SidebarSection.js';
export { SidebarSectionActions } from './components/sidebar/SidebarSectionActions.js';
export { SidebarSectionBody } from './components/sidebar/SidebarSectionBody.js';
export { SidebarSearch } from './components/sidebar/SidebarSearch.js';
export { SidebarSearchField } from './components/sidebar/SidebarSearchField.js';
export { SidebarSearchResults } from './components/sidebar/SidebarSearchResults.js';
export { useSidebarSearchField } from './hooks/useSidebarSearchField.js';
export { focusSidebarSearch } from './search/sidebar-search-registry.js';
export { setSidebarSearchQuery, useSidebarSearchQuery } from './search/sidebar-search-query.js';
export { NoticeFeed } from './components/notice-center/NoticeFeed.js';
export { NoticeCenterItem } from './components/notice-center/NoticeCenterItem.js';
export { recordNotice } from './record-notice.js';
export { StatusItem } from './components/status-line/StatusItem.js';
export { useStatusItems } from './status/status-item-registry.js';
export { TabBody } from './components/tab-kind/TabBody.js';
export { TabIndicator } from './components/tab-kind/TabIndicator.js';
export { TabKind } from './components/tab-kind/TabKind.js';
export { TabStatus } from './components/tab-kind/TabStatus.js';
export { useKeepTab, useTab } from './hooks/useTab.js';
export { useTabOpened } from './hooks/useTabOpened.js';
export { tabKind, tabKindOf } from './tab/tab-kind-registry.js';
export { createDeclarations, type Declared } from './declare/declarations.js';
export { useDeclared, useDeclaredList } from './declare/useDeclared.js';
export { useDeclaredPart } from './declare/useDeclaredPart.js';
export { useDeclaration } from './declare/useDeclaration.js';
export { TabProvider } from './tab/tab-context.js';
export { shownTabId } from './tab/shown-tab-id.js';
export { EmptyGroup } from './components/group-grid/EmptyGroup.js';
export { TabStripAction } from './components/tab-strip/TabStripAction.js';
export { useTabStrip } from './hooks/useTabStrip.js';
export type { Tab } from './tab/tab.js';
export { tabPreferences, type TabPreferences } from './tab/tab-preferences.js';
export { askBeforeLosing, type TabSaveOutcome, type UnsavedAsk } from './tab/unsaved-question.js';

/** What the trees of the lateral share: paths, moves by drag or keys, and changes drawn ahead. */
export { cutPath, isWithin, treeNodeAt, siblingsIn, type PathNode } from './tree/tree-paths.js';
export { keyAfter, spotHolds, type SpotRule, type TreeSpot } from './tree/tree-spot.js';
export { spotOfDrop, type TreeDrop } from './tree/spot-of-drop.js';
export { spotOfKey, type KeyStep, type TreeKeypress } from './tree/spot-of-key.js';
export { treeItemMode } from './tree/tree-item-mode.js';
export { topmostNodes } from './tree/topmost-nodes.js';
export { actedPaths } from './tree/acted-paths.js';
export { focusedPathOf } from './tree/focused-path.js';
export { useTreeRenameKey } from './tree/useTreeRenameKey.js';
export { useTreeMoveKeys, type TreeMoves } from './tree/useTreeMoveKeys.js';
export { useTreeRowDrag, type RowDropMark, type TreeRowDrag } from './tree/useTreeRowDrag.js';
export {
    buildsOn,
    changedPaths,
    leftPath,
    madePath,
    rewrittenPath,
    type ChangeKind,
    type Changes,
    type TreeChange,
} from './tree/tree-change.js';
export { applyChange, type TreeWords } from './tree/apply-change.js';
export { drawnChanges, type PendingOf } from './tree/drawn-changes.js';

/**
 * A tree of folders and named leaves of the lateral, as docs and models file them: its store, its
 * writes and every part it draws.
 */
export { initialFiledSlice, type FiledSlice } from './filed-tree/filed-slice.js';
export { filedActions, type FiledActions } from './filed-tree/filed-actions.js';
export { applyFiledChange } from './filed-tree/filed-changes.js';
export type { FiledLine } from './filed-tree/filed-lines.js';
export type { FiledNode } from './filed-tree/filed-node.js';
export { createFiledTree } from './filed-tree/filed-tree.js';
export type { FiledTree } from './filed-tree/filed-tree-shape.js';
export type { FiledView } from './filed-tree/filed-view.js';
export { makeFiledFolder } from './filed-tree/filed-folder.js';
export { isCopy } from './filed-tree/is-copy.js';
export { deleteFiled, type FiledHold, type FiledLeaves } from './filed-tree/filed-delete.js';
export { useDrawnFiled } from './filed-tree/useDrawnFiled.js';
export { useFiledLines } from './filed-tree/useFiledLines.js';
export { landFiledTree } from './filed-tree/land-filed-tree.js';
export { useDoomed } from './filed-tree/useDoomed.js';
export { FiledTreeView } from './components/filed-tree/FiledTreeView.js';
export { FiledRow } from './components/filed-tree/FiledRow.js';
export { FiledRowName } from './components/filed-tree/FiledRowName.js';
export { FiledRowMenu } from './components/filed-tree/FiledRowMenu.js';
export { AddMenu } from './components/add-menu/AddMenu.js';
export { AddFolderItem } from './components/add-menu/AddFolderItem.js';
export { FiledPinMark } from './components/filed-tree/FiledPinMark.js';
export { FiledCopyMark } from './components/filed-tree/FiledCopyMark.js';
export { NewFiledButton } from './components/filed-tree/NewFiledButton.js';
export { FoldAllButton } from './components/sidebar/FoldAllButton.js';
export { FiledDeleteDialog } from './components/filed-tree/FiledDeleteDialog.js';
export { workspaceResource } from './resource/workspace-resource.js';
export {
    DescriptionContext,
    useGivenDescription,
    type Description,
} from './description/description-context.js';
export { sectionKey } from './sidebar/open-sections.js';
export { useOpenFolders } from './hooks/useOpenFolders.js';
export {
    ancestorFolders,
    movedFolders,
    refusedFolders,
    standingFolders,
    withFolders,
    withoutBranch,
    withoutFolder,
    type FolderMove,
    type OpenFolders,
} from './sidebar/open-folders.js';
export { createHeldWrites } from './writes/held-writes.js';
export { closeTabsOf, openResourceTab, showTab, tabShowing } from './resource/resource-tabs.js';
