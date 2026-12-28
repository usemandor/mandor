import type { PinArea } from '@mandor/ipc';
import { useStore } from 'zustand';

import { pinsStore } from '../pins/pins-store.js';

/** The keys pinned in one of the trees of the open workspace. */
export function usePinnedKeys(area: PinArea): readonly string[] {
    return useStore(pinsStore, (state) => state.drawn[area]);
}
