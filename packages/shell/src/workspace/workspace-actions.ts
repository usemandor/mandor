import { leavesOf } from '@mandor/ipc';

import { openSections } from '../sidebar/open-sections.js';
import type { ShellData } from '../shell-data.js';
import { releaseTab } from '../tab/release-tab.js';
import { everyResourceIndex } from './parked-layouts.js';
import { switchedTo } from './workspace-switch.js';

export type WorkspaceSwitchActions = {
    /** Lets go of the arrangement kept for a workspace that is gone, as closing its tabs would. */
    forgetWorkspace: (workspaceId: string) => void;
    setActiveWorkspace: (workspaceId: string | null) => void;
};

export function workspaceSwitchActionsFor(
    get: () => ShellData,
    set: (partial: Partial<ShellData>) => void,
    persist: () => void,
): WorkspaceSwitchActions {
    function forgetOpenFolders(workspaceId: string): void {
        const { [workspaceId]: forgotten, ...openFolders } = get().openFolders;

        if (forgotten === undefined) {
            return;
        }

        set({ openFolders });
        persist();
    }

    return {
        forgetWorkspace: (workspaceId) => {
            const { [workspaceId]: forgotten, ...parked } = get().parked;
            const gone = new Set<string>();

            forgetOpenFolders(workspaceId);

            if (forgotten === undefined) {
                return;
            }

            for (const tab of leavesOf(forgotten.grid).flatMap((leaf) => leaf.tabs)) {
                releaseTab(forgotten.grid, tab.id, gone);
                gone.add(tab.id);
            }

            const state = { ...get(), parked };

            set({ parked, sections: openSections(state.sections, everyResourceIndex(state)) });
            persist();
        },
        setActiveWorkspace: (workspaceId) => {
            if (workspaceId === get().activeWorkspaceId) {
                return;
            }

            set(switchedTo(get(), workspaceId));
            persist();
        },
    };
}
