import { fireAndForget, shellStore } from '@mandor/shell';
import { useEffect } from 'react';

import type { AdoptOrigin } from '../lib/adopt-origin.js';
import { listOrigins } from '../lib/list-origins.js';
import { originFailureStore } from '../lib/origin-failure-store.js';
import { switchOrigin } from '../lib/switch-origin.js';
import { useConflictFeed } from './useConflictFeed.js';
import { useOriginList } from './useOriginList.js';
import { useOriginSyncState } from './useOriginSyncState.js';

async function openFirstOrigin(adopt: AdoptOrigin, alive: () => boolean): Promise<void> {
    const listed = await listOrigins();

    if (!alive()) {
        return;
    }

    if (!listed.ok) {
        originFailureStore.setState({ code: listed.error.code });

        return;
    }

    shellStore.getState().setOrigins(listed.value);

    const first = listed.value[0];

    if (first === undefined || shellStore.getState().activeOriginId !== null) {
        return;
    }

    const opened = await switchOrigin(first.id);

    if (!alive()) {
        return;
    }

    if (!opened.ok) {
        originFailureStore.setState({ code: opened.error.code });

        return;
    }

    await adopt(first.id, opened.value);
}

/**
 * Opens the origin the window starts in: `Local`, which main always lists first. The app
 * starts with one whether or not the user ever asked for it, so nothing here blocks the
 * window: a failure leaves whatever the app settles on when nothing opened, and is left for the
 * toasts of the window to tell, which stand below this hook. It also keeps the
 * state of the synchronization of whichever origin is open, and the clashes it holds for a person,
 * and reads the list of origins again when another process writes it.
 *
 * What adopting an origin means is of the app. Both windows boot the same way, and only what
 * they do with the origin once it is open differs.
 */
export function useOriginBoot(adopt: AdoptOrigin): void {
    useOriginSyncState();
    useConflictFeed();
    useOriginList();

    useEffect(() => {
        let alive = true;

        fireAndForget(openFirstOrigin(adopt, () => alive));

        return () => {
            alive = false;
        };
    }, [adopt]);
}
