import { useEffect, useLayoutEffect, useMemo } from 'react';

import { sectionMemory } from '../lib/section-memory.js';
import type { ViewMemory } from '../lib/view-memory.js';

/**
 * The memory of the section being drawn, told that its view is leaving to come back: what
 * unmounts with it is what has to be found again. Coming back is a return, which takes no focus.
 */
export function useSectionMemory(tab: ViewMemory, section: string): ViewMemory {
    const memory = useMemo(() => sectionMemory(tab, section), [section, tab]);

    // A layout effect: its cleanup runs before those of the views drawn under it.
    useLayoutEffect(
        () => () => {
            memory.leave(true);
        },
        [memory],
    );

    useEffect(() => {
        memory.arrive();
    }, [memory]);

    return memory;
}
