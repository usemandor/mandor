import type { EnvSlice, ScriptVariablePreview } from '../env.slice.js';
import { rulingEnvironmentId } from './ruling-environment.js';

type ScriptVariables = EnvSlice['scriptVariables'];

type RulingState = Parameters<typeof rulingEnvironmentId>[0];

/**
 * What scripts set where a send resolved, replaced by what the last one told. A send that chose no
 * environment resolved in the default of the workspace, and there is where main keeps its values.
 */
export function shownScriptVariables(
    state: RulingState & Pick<EnvSlice, 'scriptVariables'>,
    { workspaceId, environmentId }: { workspaceId: string; environmentId: string | null },
    variables: readonly ScriptVariablePreview[],
): ScriptVariables {
    const all = state.scriptVariables;
    const ruling = rulingEnvironmentId(state, workspaceId, environmentId) ?? '';

    return { ...all, [workspaceId]: { ...all[workspaceId], [ruling]: [...variables] } };
}

/** Every workspace but one: what scripts set there is forgotten in all its environments. */
export function droppedScriptVariables(all: ScriptVariables, workspaceId: string): ScriptVariables {
    return Object.fromEntries(Object.entries(all).filter(([id]) => id !== workspaceId));
}
