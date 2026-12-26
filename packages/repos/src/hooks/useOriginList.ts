import { fireAndForget, shellStore, useRepoChanged } from '@mandor/shell';

import { listOrigins } from '../lib/list-origins.js';

/** Reads the list again when another process writes it, as an agent that adds an origin does. */
export function useOriginList(): void {
    useRepoChanged(
        (change) => change.area === 'origins',
        () => {
            fireAndForget(relist());
        },
    );
}

async function relist(): Promise<void> {
    const listed = await listOrigins();

    // A list that could not be read leaves the one the window had.
    if (listed.ok) {
        shellStore.getState().setOrigins(listed.value);
    }
}
