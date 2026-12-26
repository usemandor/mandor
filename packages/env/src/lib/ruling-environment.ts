import { effectiveEnvironment, type Environment } from '@mandor/schema';

import type { EnvSlice } from '../env.slice.js';

/**
 * The id of the environment that rules what a place sends from. `chosen` is the app's own choice,
 * as a connection pins one: `null` means that choice names none, so the default of the workspace
 * rules; `undefined` means there is no own choice and the window's stands in.
 *
 * An id the list does not hold was deleted, here or on another machine, and counts as not chosen.
 * An empty list passes over nothing: it may not have been read yet.
 */
export function rulingEnvironmentId(
    state: Pick<EnvSlice, 'activeEnvironmentIds' | 'defaultEnvironmentIds' | 'environments'>,
    workspaceId: string,
    chosen: string | null | undefined,
): string | null {
    const picked =
        chosen === null
            ? null
            : (heldId(state.environments, chosen) ??
              heldId(state.environments, state.activeEnvironmentIds[workspaceId]));
    const ruling = effectiveEnvironment(picked, {
        defaultEnvironment: state.defaultEnvironmentIds[workspaceId],
    });

    return heldId(state.environments, ruling);
}

/** The id itself when it may stand: named, and not missing from a list that was read. */
function heldId(
    environments: readonly Environment[],
    id: string | null | undefined,
): string | null {
    if (id === undefined || id === null) {
        return null;
    }

    const missing = environments.length > 0 && !environments.some((each) => each.id === id);

    return missing ? null : id;
}
