import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { shellStore } from '../shell-store.js';
import type { TabKindSpec } from '../tab/tab-kind-registry.js';
import type { Tab } from '../tab/tab.js';

/** The cleanup of a kind that never retitles: there was nothing to stop listening to. */
function NOTHING_TO_STOP(): void {
    return undefined;
}

/**
 * Takes the mark off a tab looking at nothing once what it looks at is there again. It reads the
 * mark when the thing appears and never follows it, so marking what is still drawn leaves it.
 */
export function useFoundAgain(kind: TabKindSpec, resource: Tab['resource']): void {
    const subscribe = useCallback(
        (onChange: () => void) => kind.subscribeTitles?.(onChange) ?? NOTHING_TO_STOP,
        [kind],
    );
    const read = useCallback(() => kind.present?.(resource) ?? false, [kind, resource]);
    const present = useSyncExternalStore(subscribe, read, read);

    useEffect(() => {
        const { resources, restoreResource } = shellStore.getState();

        if (present && resources[resource]?.missing === true) {
            restoreResource(resource);
        }
    }, [present, resource]);
}
