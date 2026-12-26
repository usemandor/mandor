import { createViewMemory, type ViewMemory } from '@mandor/ui';

import { shellStore } from '../shell-store.js';
import { openTabIds } from '../workspace/parked-layouts.js';

const memories = new Map<string, ViewMemory>();

/** What the views of one tab remember while another covers them, until the tab is closed. */
export function memoryOfTab(tabId: string): ViewMemory {
    const memory = memories.get(tabId) ?? createViewMemory();

    memories.set(tabId, memory);

    return memory;
}

// A tab of a workspace that is not in front is still open: only one in no layout is closed.
shellStore.subscribe((state, previous) => {
    if (state.grid === previous.grid && state.parked === previous.parked) {
        return;
    }

    const open = openTabIds(state);

    for (const [tabId, memory] of memories) {
        if (!open.has(tabId)) {
            memories.delete(tabId);
            memory.dispose();
        }
    }
});
