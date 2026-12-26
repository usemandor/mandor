import {
    type EnvironmentPlace,
    environmentScope,
    variableScopeOf,
} from '../environment/environment-scope.js';
import { scriptPlaceOf } from '../script/script-place.js';
import type { ScriptVariables } from '../script/script-variables.js';
import type { VariableScope } from '@mandor/vars';

/** What scripts set, only to be read. */
export type SetByScripts = Pick<ScriptVariables, 'values'>;

type SocketPlace = {
    workspaceId: string;
    environmentId: string | null;
    /** The folder a saved message hangs from; null for what lives in no folder. */
    parentPath: string | null;
};

/**
 * The levels everything a socket carries resolves against: a frame, an operation, the url whose
 * schema is asked. What scripts set is the strongest one, as in the handshake and in the hover of
 * the window: a token a script fetched on connect is there for the first message. Without
 * `scriptValues` the app runs no script and there is no such level.
 */
export async function socketScope(
    place: EnvironmentPlace,
    { workspaceId, environmentId, parentPath }: SocketPlace,
    scriptValues: SetByScripts | undefined,
): Promise<VariableScope> {
    const scope = await environmentScope(place, workspaceId, environmentId, parentPath);

    if (scriptValues === undefined) {
        return variableScopeOf(scope);
    }

    return variableScopeOf(
        scope,
        scriptValues.values(await scriptPlaceOf(place, { workspaceId, environmentId })),
    );
}
