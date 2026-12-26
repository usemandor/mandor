import type { Environment } from '@mandor/schema';
import { useShellStore } from '@mandor/shell';
import { useStore } from 'zustand';

import { envStore } from '../env-store.js';
import { rulingEnvironmentId } from '../lib/ruling-environment.js';

/**
 * The environment that rules the window, of the ones handed in: what a place with no choice of
 * its own resolves against. None when nothing was chosen and the workspace has no default.
 */
export function useWindowEnvironment(options: readonly Environment[]): Environment | undefined {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const rulingId = useStore(envStore, (state) =>
        workspaceId === null ? null : rulingEnvironmentId(state, workspaceId, undefined),
    );

    return options.find((environment) => environment.id === rulingId);
}
