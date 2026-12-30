import { useStore } from 'zustand';

import { sectionDraft } from '../sidebar/section-draft.js';
import { useShellStore } from './useShellStore.js';

/** The height the person gave an open section, as it stands or as it is being dragged. */
export function useSectionHeight(
    id: string,
    { fills, open }: { fills: boolean; open: boolean },
): number | undefined {
    const dragged = useStore(sectionDraft, (state) => state.heights[id]);
    const kept = useShellStore((state) => state.panels.sectionHeights?.[id]);

    if (fills || !open) {
        return undefined;
    }

    return dragged ?? kept;
}
