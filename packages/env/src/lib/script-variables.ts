import type { ScriptVariablePreview } from '@mandor/ipc';

import type { EnvSlice } from '../env.slice.js';
import { rulingEnvironmentId } from './ruling-environment.js';

type ScriptVariables = EnvSlice['scriptVariables'];

type RulingState = Parameters<typeof rulingEnvironmentId>[0];

/** Where scripts set their values: one environment of a workspace, or none. */
export type ScriptValuesPlace = { workspaceId: string; environmentId: string | null };

/**
 * What scripts set where a send resolved, replaced by what the last one told. A send that chose no
 * environment resolved in the default of the workspace, and there is where main keeps its values.
 */
export function shownScriptVariables(
    state: RulingState & Pick<EnvSlice, 'scriptVariables'>,
    { workspaceId, environmentId }: ScriptValuesPlace,
    variables: readonly ScriptVariablePreview[],
): ScriptVariables {
    const all = state.scriptVariables;
    const ruling = rulingEnvironmentId(state, workspaceId, environmentId) ?? '';

    return { ...all, [workspaceId]: { ...all[workspaceId], [ruling]: [...variables] } };
}

/**
 * What main answered about a whole workspace. An environment a send told about while the answer
 * was on its way (its list is not the one of `asked`) keeps what the send said, which is newer.
 */
export function readScriptVariables(
    all: ScriptVariables,
    asked: ScriptVariables,
    workspaceId: string,
    read: Readonly<Record<string, ScriptVariablePreview[]>>,
): ScriptVariables {
    const before = asked[workspaceId];
    const newer = Object.entries(all[workspaceId] ?? {}).filter(
        ([environmentId, list]) => before?.[environmentId] !== list,
    );

    return { ...all, [workspaceId]: { ...read, ...Object.fromEntries(newer) } };
}

/** Every workspace but one: what scripts set there is forgotten in all its environments. */
export function droppedScriptVariables(all: ScriptVariables, workspaceId: string): ScriptVariables {
    return Object.fromEntries(Object.entries(all).filter(([id]) => id !== workspaceId));
}

/** The same values without one name in one place: there the environment rules again. */
export function withoutScriptVariable(
    all: ScriptVariables,
    { workspaceId, environmentId }: ScriptValuesPlace,
    name: string,
): ScriptVariables {
    const place = environmentId ?? '';
    const left = (all[workspaceId]?.[place] ?? []).filter((variable) => variable.name !== name);

    return { ...all, [workspaceId]: { ...all[workspaceId], [place]: left } };
}

/** What a script set under a name in one place, or undefined when the written value rules. */
export function scriptValueAt(
    all: ScriptVariables,
    { workspaceId, environmentId }: ScriptValuesPlace,
    name: string,
): string | undefined {
    const set = all[workspaceId]?.[environmentId ?? ''];

    return set?.find((variable) => variable.name === name)?.preview;
}
