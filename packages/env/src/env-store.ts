import type { CoreBridge, EnvironmentChanges } from '@mandor/ipc';
import type { Environment, Variable } from '@mandor/schema';
import {
    bridge as rendererBridge,
    createLatestRead,
    createLatestReadPerKey,
    scopeToOrigin,
} from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { initialEnvSlice, secretWritesAfter, type EnvSlice } from './env.slice.js';
import { scriptVariableActions, type ScriptVariableActions } from './script-variable-actions.js';

type EnvActions = {
    /** Lets go of the code of the last failure, once it was told. */
    clearError: () => void;
    /** The id of the environment it made, or null when the bridge refused. */
    create: (workspaceId: string, name: string) => Promise<string | null>;
    load: (workspaceId: string) => Promise<void>;
    remove: (workspaceId: string, environmentId: string) => Promise<void>;
    reset: () => void;
    setActive: (workspaceId: string, environmentId: string | null) => Promise<void>;
    /** The whole list of variables of one environment, as a field or a dialog leaves it. */
    setVariables: (
        workspaceId: string,
        environmentId: string,
        variables: readonly Variable[],
    ) => Promise<boolean>;
    /** Answers whether the change is written and the list read again. */
    update: (
        workspaceId: string,
        environmentId: string,
        changes: EnvironmentChanges,
    ) => Promise<boolean>;
    /**
     * The whole list of the globals of the origin. It is on screen at once; a refusal puts the
     * previous list back and keeps the code. Answers whether it is written.
     */
    setGlobals: (variables: readonly Variable[]) => Promise<boolean>;
    /** The environment that rules a workspace when nobody chose one; null takes it away. */
    setDefault: (workspaceId: string, environmentId: string | null) => Promise<void>;
};

type EnvStore = EnvActions & EnvSlice & ScriptVariableActions;
export type EnvStoreApi = StoreApi<EnvStore>;

function actionsFor(
    bridge: CoreBridge,
    set: EnvStoreApi['setState'],
    get: () => EnvStore,
): EnvActions & ScriptVariableActions {
    const scripted = scriptVariableActions(bridge, set, get);
    // The list, the active ones and the variables on screen are of the workspace asked for last.
    const ask = createLatestRead();
    const askList = createLatestReadPerKey();

    /**
     * Reads again the list of a workspace after writing to it, and answers it. It reaches the
     * screen only while that workspace is the one read: a field writes a while after it is typed
     * in, so its write may land once the window holds another.
     */
    const reload = async (workspaceId: string): Promise<Environment[] | null> => {
        const latest = askList(workspaceId);
        const result = await bridge.environment.list({ workspaceId });

        if (!result.ok) {
            set({ error: result.error.code });

            return null;
        }

        if (latest() && workspaceId === get().readWorkspaceId) {
            set({ environments: result.value, error: null });
        }

        return result.value;
    };

    const setActive = async (workspaceId: string, environmentId: string | null): Promise<void> => {
        const result = await bridge.environment.saveActive({ workspaceId, environmentId });

        if (!result.ok) {
            set({ error: result.error.code });

            return;
        }

        set((state) => ({
            activeEnvironmentIds: changedActive(
                state.activeEnvironmentIds,
                workspaceId,
                environmentId,
            ),
            error: null,
        }));
    };

    const actions: EnvActions & ScriptVariableActions = {
        ...scripted,
        clearError: () => {
            set({ error: null });
        },
        create: async (workspaceId, name) => {
            const result = await bridge.environment.create({ workspaceId, name });

            if (!result.ok) {
                set({ error: result.error.code });

                return null;
            }

            const listed = await reload(workspaceId);
            const chosen = get().activeEnvironmentIds[workspaceId];

            // A choice naming an environment that is gone is no choice: the new one takes it.
            if (listed !== null && !listed.some((each) => each.id === chosen)) {
                await setActive(workspaceId, result.value.id);
            }

            return result.value.id;
        },
        load: async (workspaceId) => {
            const latest = ask();
            const latestList = askList(workspaceId);
            const [listed, active, preset, globals] = await Promise.all([
                bridge.environment.list({ workspaceId }),
                bridge.environment.loadActive(),
                bridge.environment.loadDefault({ workspaceId }),
                bridge.globals.read({}),
                scripted.readScriptVariables(workspaceId),
            ]);

            if (!latest()) {
                return;
            }

            if (!listed.ok) {
                set({ error: listed.error.code, readWorkspaceId: workspaceId });

                return;
            }

            if (!active.ok) {
                set({ error: active.error.code, readWorkspaceId: workspaceId });

                return;
            }

            // A write of this workspace may have read its list again meanwhile: that one is newer.
            const outdated = !latestList() && get().readWorkspaceId === workspaceId;

            set({
                readWorkspaceId: workspaceId,
                environments: outdated ? get().environments : listed.value,
                activeEnvironmentIds: active.value,
                defaultEnvironmentIds: changedActive(
                    get().defaultEnvironmentIds,
                    workspaceId,
                    preset.ok ? preset.value.environmentId : null,
                ),
                // Globals the origin cannot read resolve nothing: the fields say so by their tone.
                globals: globals.ok ? globals.value.variables : [],
                error: null,
            });
        },
        remove: async (workspaceId, environmentId) => {
            const result = await bridge.environment.delete({ workspaceId, environmentId });

            if (!result.ok) {
                set({ error: result.error.code });

                return;
            }

            // Main forgot what scripts set in it, and here it would come back with its id.
            await Promise.all([reload(workspaceId), scripted.readScriptVariables(workspaceId)]);

            if (environmentId === get().activeEnvironmentIds[workspaceId]) {
                await setActive(workspaceId, null);
            }
        },
        reset: () => {
            set({ ...initialEnvSlice(), ...actions }, true);
        },
        setActive,
        setVariables: (workspaceId, environmentId, variables) =>
            actions.update(workspaceId, environmentId, { variables: [...variables] }),
        setGlobals: async (variables) => {
            const before = get().globals;
            const shown = [...variables];

            set({ globals: shown });

            const result = await bridge.globals.write({ globals: { variables: shown } });

            // Only the list this write put on screen goes back: one a later write put there since
            // is not this write's to undo.
            if (!result.ok) {
                set(
                    get().globals === shown
                        ? { error: result.error.code, globals: before }
                        : { error: result.error.code },
                );

                return false;
            }

            set((state) => ({ error: null, secretWrites: secretWritesAfter(state, shown) }));

            return true;
        },
        setDefault: async (workspaceId, environmentId) => {
            const result = await bridge.environment.saveDefault({ workspaceId, environmentId });

            if (!result.ok) {
                set({ error: result.error.code });

                return;
            }

            set((state) => ({
                defaultEnvironmentIds: changedActive(
                    state.defaultEnvironmentIds,
                    workspaceId,
                    environmentId,
                ),
                error: null,
            }));
        },
        update: async (workspaceId, environmentId, changes) => {
            const result = await bridge.environment.update({ workspaceId, environmentId, changes });

            if (!result.ok) {
                set({ error: result.error.code });

                return false;
            }

            set((state) => ({ secretWrites: secretWritesAfter(state, changes.variables) }));

            // A value written by hand takes the place of what a script set under its name.
            const [listed] = await Promise.all([
                reload(workspaceId),
                scripted.readScriptVariables(workspaceId),
            ]);

            return listed !== null;
        },
    };

    return actions;
}

function changedActive(
    active: Record<string, string>,
    workspaceId: string,
    environmentId: string | null,
): Record<string, string> {
    if (environmentId !== null) {
        return { ...active, [workspaceId]: environmentId };
    }

    return Object.fromEntries(Object.entries(active).filter(([id]) => id !== workspaceId));
}

export function createEnvStore(bridge: CoreBridge): EnvStoreApi {
    return createStore<EnvStore>()((set, get) => {
        const actions = actionsFor(bridge, set, get);

        return { ...initialEnvSlice(), ...actions };
    });
}

export const envStore = scopeToOrigin(createEnvStore(rendererBridge));
