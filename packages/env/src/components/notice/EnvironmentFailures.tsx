import { useFailureToast } from '@mandor/shell';
import { useEffect, useEffectEvent } from 'react';
import { useStore } from 'zustand';

import { envStore } from '../../env-store.js';

/**
 * Tells what the environments and the globals could not read, save or choose. The store keeps
 * the code of the failure and it is let go once told, so the same one is told again. It draws
 * nothing, and the window mounts it once.
 */
export function EnvironmentFailures() {
    const notifyFailure = useEffectEvent(useFailureToast());
    const error = useStore(envStore, (state) => state.error);

    useEffect(() => {
        if (error === null) {
            return;
        }

        notifyFailure(error, envStore.getState().errorDetail);
        envStore.getState().clearError();
    }, [error]);

    return null;
}
