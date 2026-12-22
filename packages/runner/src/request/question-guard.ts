import { itemParentOf } from '@mandor/schema';

import { type EnvironmentPlace, environmentScope } from '../environment/environment-scope.js';
import { scriptPlaceOf } from '../script/script-place.js';
import type { ScriptVariables } from '../script/script-variables.js';
import { noEffects } from './apply-script-effects.js';
import type { SendGuard } from './guarded-resolution.js';
import type { HttpSendRequest } from './http-send.js';

/**
 * The guard of a question the app asks for the person about a request: the schema of its server,
 * its code in another language. No script runs for it, yet it resolves with what they set before,
 * as the send would, and under the same rule of destination: a host a script chose gets no secret.
 */
export async function questionGuard(
    set: Pick<ScriptVariables, 'values'>,
    place: EnvironmentPlace,
    input: Omit<HttpSendRequest, 'sendId'>,
): Promise<SendGuard> {
    const { workspaceId, environmentId, itemPath, request } = input;
    const at = await scriptPlaceOf(place, input);
    const scope = await environmentScope(place, workspaceId, environmentId, itemParentOf(itemPath));

    return { scope, script: set.values(at), base: request, applied: noEffects(request) };
}
