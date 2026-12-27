import { leavesOf } from '@mandor/ipc';
import type { ViewMemory } from '@mandor/ui';
import { useEffect, useLayoutEffect } from 'react';

import { shellStore } from '../shell-store.js';
import { memoryOfTab } from '../tab/tab-memories.js';

function isFrontTab(tabId: string): boolean {
    return leavesOf(shellStore.getState().grid).some((leaf) => leaf.activeTab === tabId);
}

/**
 * The memory of the tab being drawn, told that its view is leaving to come back: what unmounts
 * with it is what has to be found again. A tab still in front whose panel is on screen only
 * leaves because the grid is rebuilt, and that is no return of the reader.
 */
export function useTabMemory(tabId: string, panel: { readonly isVisible: boolean }): ViewMemory {
    const memory = memoryOfTab(tabId);

    // A layout effect: its cleanup runs before those of the views drawn under it.
    useLayoutEffect(
        () => () => {
            memory.leave(!panel.isVisible || !isFrontTab(tabId));
        },
        [memory, panel, tabId],
    );

    useEffect(() => {
        memory.arrive();
    }, [memory]);

    return memory;
}
