import { bridge, fireAndForget, shellStore } from '@mandor/shell';
import { useEffect } from 'react';

import type { AdoptOrigin } from '../lib/adopt-origin.js';
import { listOrigins } from '../lib/list-origins.js';
import { originFailureStore } from '../lib/origin-failure-store.js';
import { switchOrigin } from '../lib/switch-origin.js';
import { useConflictFeed } from './useConflictFeed.js';
import { useOriginList } from './useOriginList.js';
import { useOriginSyncState } from './useOriginSyncState.js';

/** Opens one origin into the window; what refused it is left for the toasts to tell. */
async function openOne(id: string, adopt: AdoptOrigin, alive: () => boolean): Promise<boolean> {
    const opened = await switchOrigin(id);

    if (!alive()) {
        return true;
    }

    if (!opened.ok) {
        originFailureStore.setState({ code: opened.error.code });

        return false;
    }

    await adopt(id, opened.value);

    return true;
}

async function openStartingOrigin(adopt: AdoptOrigin, alive: () => boolean): Promise<void> {
    const [listed, active] = await Promise.all([listOrigins(), bridge.origin.active()]);

    if (!alive()) {
        return;
    }

    if (!listed.ok) {
        originFailureStore.setState({ code: listed.error.code });

        return;
    }

    shellStore.getState().setOrigins(listed.value);

    const local = listed.value[0];

    if (local === undefined || shellStore.getState().activeOriginId !== null) {
        return;
    }

    const wanted = (active.ok ? active.value.id : null) ?? local.id;
    const opened = await openOne(wanted, adopt, alive);

    // The one the app was left in did not open: `Local` always can.
    if (!opened && wanted !== local.id) {
        await openOne(local.id, adopt, alive);
    }
}

/**
 * Opens the origin the window starts in: the one main already works in, which is the one the app
 * was left in, or `Local`, which main always lists first. The app starts with one whether or not
 * the user ever asked for it, so nothing here blocks the window: a failure leaves whatever the
 * app settles on when nothing opened, and is left for the toasts of the window to tell, which
 * stand below this hook. It also keeps the state of the synchronization of whichever origin is
 * open, and the clashes it holds for a person, and reads the list of origins again when another
 * process writes it.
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

        fireAndForget(openStartingOrigin(adopt, () => alive));

        return () => {
            alive = false;
        };
    }, [adopt]);
}
