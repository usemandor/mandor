import { type EnvironmentPlace, rulingEnvironmentId } from '../environment/environment-scope.js';
import type { ScriptVariablesPlace } from './script-place-key.js';

/**
 * The place whose values the scripts of a send or a connection read and set. With no environment
 * chosen it is the default of the workspace, the one the send resolves against: a value set there
 * is the same one whoever later chooses that environment by hand reads.
 */
export async function scriptPlaceOf(
    place: EnvironmentPlace,
    input: { workspaceId: string; environmentId: string | null },
): Promise<ScriptVariablesPlace> {
    const { workspaceId, environmentId } = input;

    return {
        origin: place.repo,
        workspaceId,
        environmentId: await rulingEnvironmentId(place.root, workspaceId, environmentId),
    };
}
