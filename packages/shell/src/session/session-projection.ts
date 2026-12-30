import type { UiSession } from '@mandor/ipc';

import type { ShellData } from '../shell-data.js';

/**
 * What the window writes down about itself. The grid goes as it is: the session file is the
 * same shape the store holds, so there is no second layout to keep in step with the first.
 */
export function sessionOf(state: ShellData): UiSession {
    return {
        version: 2,
        activeWorkspaceId: state.activeWorkspaceId,
        activeGroupId: state.activeGroupId,
        grid: state.grid,
        panels: { ...state.panels },
        tabState: { ...state.tabState },
        sections: { ...state.sections },
        ...lastSectionsOf(state),
        ...openFoldersOf(state),
        ...parkedOf(state),
    };
}

/** The section last picked in each kind of strip, once somebody picked one. */
function lastSectionsOf({ lastSections }: ShellData): Pick<UiSession, 'lastSections'> {
    return Object.keys(lastSections).length === 0 ? {} : { lastSections: { ...lastSections } };
}

/** The folders left open in each tree, once somebody opened one. */
function openFoldersOf({ openFolders }: ShellData): Pick<UiSession, 'openFolders'> {
    const entries = Object.entries(openFolders).map(
        ([id, trees]) => [id, openTrees(trees)] as const,
    );

    return entries.length === 0 ? {} : { openFolders: Object.fromEntries(entries) };
}

function openTrees(trees: ShellData['openFolders'][string]): Record<string, string[]> {
    return Object.fromEntries(Object.entries(trees).map(([tree, open]) => [tree, [...open]]));
}

/** The arrangement of each workspace set aside; what was closed in them is not written down. */
function parkedOf({ parked }: ShellData): Pick<UiSession, 'parked'> {
    const entries = Object.entries(parked).map(
        ([id, { activeGroupId, grid }]) => [id, { activeGroupId, grid }] as const,
    );

    return entries.length === 0 ? {} : { parked: Object.fromEntries(entries) };
}
