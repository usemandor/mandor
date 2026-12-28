import type { Environment, Variable } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import { useStore } from 'zustand';

import { envStore } from '../env-store.js';
import { rulingEnvironmentId } from '../lib/ruling-environment.js';

export type RulingEnvironment = {
    environment: Environment | undefined;
    /** Its id, known before the list that holds it is read. */
    environmentId: string | null;
    /** Writes what a field of the workspace declares; with none in force there is nowhere to. */
    declare: (variables: readonly Variable[]) => void;
};

/**
 * The environment in force for a workspace: what its settings and its items resolve against, and
 * where a variable declared from one of them goes. With none chosen on this machine the default
 * of the workspace rules, as it does in main.
 */
export function useRulingEnvironment(workspaceId: string | null): RulingEnvironment {
    const environmentId = useStore(envStore, (state) =>
        workspaceId === null ? null : rulingEnvironmentId(state, workspaceId, undefined),
    );
    const environments = useStore(envStore, (state) => state.environments);
    const environment = environments.find((each) => each.id === environmentId);

    function declare(variables: readonly Variable[]): void {
        if (workspaceId !== null && environment !== undefined) {
            fireAndForget(envStore.getState().setVariables(workspaceId, environment.id, variables));
        }
    }

    return { environment, environmentId, declare };
}
