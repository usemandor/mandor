import type { CoreBridge, EnvironmentChanges } from '@mandor/ipc';
import type { Variable } from '@mandor/schema';
import {
    bridge as rendererBridge,
    createLandedRead,
    createLatestReadPerKey,
    createLatestWorkspaceRead,
    fireAndForget,
    scopeToOrigin,
} from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import {
    changedActive,
    initialEnvSlice,
    listOnDisk,
    refusedRead,
    secretWritesAfter,
    type EnvSlice,
} from './env.slice.js';
import { environmentListActions, type EnvironmentListActions } from './environment-list-actions.js';
import { scriptVariableActions, type ScriptVariableActions } from './script-variable-actions.js';

type EnvActions = {
    /** Lets go of the code of the last failure, once it was told. */
    clearError: () => void;
    load: (workspaceId: string) => Promise<void>;
    /** Lets go of what was read of a workspace, once the window holds none. */
    release: () => void;
    reset: () => void;
    /** The whole list of variables of one environment, as a field or a dialog leaves it. */
    setVariables: (
        workspaceId: string,
        environmentId: string,
        variables: readonly Variable[],
    ) => Promise<boolean>;
    /**
     * A new name is on the list at once. Answers whether the change is written and the list read
     * again.
     */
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
};

type EnvStore = EnvActions & EnvironmentListActions & EnvSlice & ScriptVariableActions;
export type EnvStoreApi = StoreApi<EnvStore>;

/** The globals of the origin on their own, for a window with no workspace to load. */
async function readGlobals(
    bridge: CoreBridge,
    latest: () => boolean,
    set: EnvStoreApi['setState'],
): Promise<void> {
    const read = await bridge.globals.read({});

    if (latest()) {
        set({ globals: read.ok ? read.value.variables : [] });
    }
}

function actionsFor(
    bridge: CoreBridge,
    set: EnvStoreApi['setState'],
    get: () => EnvStore,
): EnvActions & EnvironmentListActions & ScriptVariableActions {
    const scripted = scriptVariableActions(bridge, set, get);
    // The list, the active ones and the variables on screen are of the open workspace.
    const ask = createLatestWorkspaceRead();
    const askList = createLatestReadPerKey();

    const readList = createLandedRead();

    /**
     * Reads again the list of a workspace after writing to it. It reaches the screen only while
     * that workspace is the one read: a field writes a while after it is typed in, so its write
     * may land once the window holds another.
     */
    const reload = (workspaceId: string) => {
        // A load still on its way learns that its list is older than this one.
        askList(workspaceId);

        return readList(
            workspaceId,
            () => bridge.environment.list({ workspaceId }),
            (result) => {
                if (!result.ok) {
                    set({ error: result.error.code });

                    return;
                }

                if (workspaceId === get().readWorkspaceId) {
                    set((state) => listOnDisk(state, workspaceId, result.value));
                }
            },
        );
    };

    const listed = environmentListActions({ bridge, set, get, reload });

    const actions: EnvActions & EnvironmentListActions & ScriptVariableActions = {
        ...scripted,
        ...listed.actions,
        clearError: () => {
            set({ error: null, errorDetail: undefined });
        },
        load: async (workspaceId) => {
            const latest = ask(workspaceId);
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
                set(refusedRead(get(), workspaceId, listed.error.code));

                return;
            }

            if (!active.ok) {
                set(refusedRead(get(), workspaceId, active.error.code));

                return;
            }

            // A write of this workspace may have read its list again meanwhile: that one is newer.
            const outdated = !latestList() && get().readWorkspaceId === workspaceId;

            set({
                readWorkspaceId: workspaceId,
                ...listOnDisk(get(), workspaceId, outdated ? get().onDisk : listed.value),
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
        release: () => {
            // A load still on its way is older than this, and would bring the list back.
            const latest = ask('');

            scripted.dropScriptVariables(get().readWorkspaceId ?? '');
            set({ environments: [], onDisk: [], readWorkspaceId: null });
            // The globals are of the origin and stay, read again: emptying it takes them.
            fireAndForget(readGlobals(bridge, latest, set));
        },
        reset: () => {
            set({ ...initialEnvSlice(), ...actions }, true);
        },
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
        update: listed.update,
    };

    return actions;
}

export function createEnvStore(bridge: CoreBridge): EnvStoreApi {
    return createStore<EnvStore>()((set, get) => {
        const actions = actionsFor(bridge, set, get);

        return { ...initialEnvSlice(), ...actions };
    });
}

export const envStore = scopeToOrigin(createEnvStore(rendererBridge));
