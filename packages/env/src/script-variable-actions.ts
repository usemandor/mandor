import type { CoreBridge, ErrorCode, ScriptVariablePreview } from '@mandor/ipc';

import type { EnvSlice } from './env.slice.js';
import { createLatestReadPerKey } from './lib/latest-read-per-key.js';
import {
    droppedScriptVariables,
    readScriptVariables,
    type ScriptValuesPlace,
    shownScriptVariables,
    withoutScriptVariable,
} from './lib/script-variables.js';

/** What the window does with the values scripts set; main holds them and here are their previews. */
export type ScriptVariableActions = {
    /** Asks main what scripts set in a workspace: a run before this one may have left something. */
    readScriptVariables: (workspaceId: string) => Promise<void>;
    /**
     * What scripts set where a send resolved, as the last one told it. With no environment chosen
     * that is the default of the workspace, where main keeps it.
     */
    showScriptVariables: (
        workspaceId: string,
        environmentId: string | null,
        variables: readonly ScriptVariablePreview[],
    ) => void;
    /** Forgets what scripts set in every environment of a workspace, once main forgot it. */
    dropScriptVariables: (workspaceId: string) => void;
    /** Lets go of one value, in main and then here; a refusal hands its code back. */
    dropScriptVariable: (place: ScriptValuesPlace, name: string) => Promise<ErrorCode | null>;
};

type Update = (change: (state: EnvSlice) => Pick<EnvSlice, 'scriptVariables'>) => void;

/** The actions over what scripts set: main holds the values, and this side only what it was shown. */
export function scriptVariableActions(
    bridge: Pick<CoreBridge, 'scripts'>,
    update: Update,
    get: () => EnvSlice,
): ScriptVariableActions {
    const ask = createLatestReadPerKey();

    return {
        readScriptVariables: async (workspaceId) => {
            const latest = ask(workspaceId);
            const asked = get().scriptVariables;
            const read = await bridge.scripts.readVariables(workspaceId);

            if (!read.ok || !latest()) {
                return;
            }

            const { environments } = read.value;

            update(({ scriptVariables }) => ({
                scriptVariables: readScriptVariables(
                    scriptVariables,
                    asked,
                    workspaceId,
                    environments,
                ),
            }));
        },
        showScriptVariables: (workspaceId, environmentId, variables) => {
            update((state) => ({
                scriptVariables: shownScriptVariables(
                    state,
                    { workspaceId, environmentId },
                    variables,
                ),
            }));
        },
        dropScriptVariables: (workspaceId) => {
            update(({ scriptVariables }) => ({
                scriptVariables: droppedScriptVariables(scriptVariables, workspaceId),
            }));
        },
        dropScriptVariable: async (place, name) => {
            const dropped = await bridge.scripts.dropVariable({ ...place, name });

            if (!dropped.ok) {
                return dropped.error.code;
            }

            update(({ scriptVariables }) => ({
                scriptVariables: withoutScriptVariable(scriptVariables, place, name),
            }));

            return null;
        },
    };
}
