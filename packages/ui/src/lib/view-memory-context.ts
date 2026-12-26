import { createContext } from 'react';

import type { ViewMemory } from './view-memory.js';

/** The memory of the tab being drawn; nothing outside one. */
export const ViewMemoryContext = createContext<ViewMemory | null>(null);
