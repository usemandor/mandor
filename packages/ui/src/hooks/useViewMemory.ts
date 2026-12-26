import { use, useState } from 'react';

import { ViewMemoryContext } from '../lib/view-memory-context.js';
import { createViewMemory, type ViewMemory } from '../lib/view-memory.js';

/** The memory of the tab this is drawn in; anywhere else, one of its own that goes with it. */
export function useViewMemory(): ViewMemory {
    const provided = use(ViewMemoryContext);
    const [own] = useState(createViewMemory);

    return provided ?? own;
}
