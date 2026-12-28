import type { PropsWithChildren } from 'react';

import { ViewMemoryContext } from '../lib/view-memory-context.js';
import { createViewMemory } from '../lib/view-memory.js';

/** A tab for a test: what is drawn in `Tab` finds again what it remembered until it is closed. */
export function tabOfTest() {
    const memory = createViewMemory();

    function Tab({ children }: PropsWithChildren) {
        return <ViewMemoryContext value={memory}>{children}</ViewMemoryContext>;
    }

    return {
        Tab,
        /** Closes the tab: everything it held is let go. */
        close: (): void => {
            memory.dispose();
        },
        /** Unmounts the view as a tab does when another one covers it, and comes back to it. */
        away: (unmount: () => void): void => {
            memory.leave(true);
            unmount();
            memory.arrive();
        },
    };
}
