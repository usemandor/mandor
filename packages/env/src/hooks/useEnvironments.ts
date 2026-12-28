import type { Environment } from '@mandor/schema';
import { fireAndForget, onScriptsForgotten, useRepoChanged, useShellStore } from '@mandor/shell';
import { useEffect } from 'react';
import { useStore } from 'zustand';

import { envStore } from '../env-store.js';
import { reloadEnvironments } from '../lib/reload-environments.js';

/**
 * The environments of the workspace on screen, brought in by whoever is going to show them.
 *
 * They are read again when their files, or the file of the workspace that holds its variables,
 * change on disk without the window; what scripts set in them, when this machine forgets it.
 */
export function useEnvironments(): readonly Environment[] {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);

    useEffect(() => {
        if (workspaceId === null) {
            envStore.getState().release();
        } else {
            fireAndForget(envStore.getState().load(workspaceId));
        }
    }, [workspaceId]);

    useEffect(() => {
        if (workspaceId === null) {
            return undefined;
        }

        return onScriptsForgotten(() => {
            fireAndForget(envStore.getState().readScriptVariables(workspaceId));
        });
    }, [workspaceId]);

    useRepoChanged(
        (entity) =>
            entity.area === 'globals' ||
            ((entity.area === 'environment' || entity.area === 'workspace') &&
                entity.workspaceId === workspaceId),
        () => {
            // With no workspace only the globals can have changed, and letting go reads them.
            if (workspaceId === null) {
                envStore.getState().release();
            } else {
                fireAndForget(reloadEnvironments(workspaceId));
            }
        },
    );

    return useStore(envStore, (state) => state.environments);
}
