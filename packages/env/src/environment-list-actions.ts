import type { CoreBridge, EnvironmentChanges, Result } from '@mandor/ipc';
import { createEnvironment, newId, type Environment } from '@mandor/schema';
import {
    aheadRows,
    createAheadQueue,
    rowAdded,
    rowGone,
    rowPatched,
    writeAhead,
} from '@mandor/shell';
import type { StoreApi } from 'zustand/vanilla';

import { changedActive, paintedList, secretWritesAfter, type EnvSlice } from './env.slice.js';
import type { ScriptVariableActions } from './script-variable-actions.js';

/** What changes which environments a workspace has and which one is in force: painted at once. */
export type EnvironmentListActions = {
    /**
     * Makes an environment under the id given, on the list at once. Answers that id, or null when
     * main refused it and it was taken back; `typedSince` is then asked for what was typed in it.
     */
    create: (
        workspaceId: string,
        name: string,
        id?: string,
        typedSince?: () => string | undefined,
    ) => Promise<string | null>;
    /** Takes one off the list at once; answers whether it is deleted. */
    remove: (workspaceId: string, environmentId: string) => Promise<boolean>;
    setActive: (workspaceId: string, environmentId: string | null) => Promise<void>;
    /** The environment that rules a workspace when nobody chose one; null takes it away. */
    setDefault: (workspaceId: string, environmentId: string | null) => Promise<void>;
};

type Store = EnvSlice & EnvironmentListActions & ScriptVariableActions;

type Wiring = {
    bridge: CoreBridge;
    set: StoreApi<Store>['setState'];
    get: () => Store;
    /** Reads the list of a workspace again and puts it on screen. */
    reload: (workspaceId: string) => Promise<{ ok: boolean }>;
};

/** What the store takes from here beside its actions: the change of one environment. */
type EnvironmentLists = {
    actions: EnvironmentListActions;
    update: (
        workspaceId: string,
        environmentId: string,
        changes: EnvironmentChanges,
    ) => Promise<boolean>;
};

/** The choices a workspace keeps, by the field of the store that holds them. */
type Choice = 'activeEnvironmentIds' | 'defaultEnvironmentIds';

export function environmentListActions({ bridge, set, get, reload }: Wiring): EnvironmentLists {
    const queue = createAheadQueue();
    const ahead = (read: () => Promise<unknown>, typedSince?: () => string | undefined) =>
        aheadRows<Environment>({
            queue,
            pending: () => get().pending,
            setPending: (pending) => {
                set((state) => paintedList(state, pending));
            },
            refused: (code, typed) => {
                set({ error: code, errorDetail: typed ?? typedSince?.() });
            },
            read,
        });

    /** Puts a choice on screen and saves it; a refusal puts the one before back. */
    const choose = async (
        choice: Choice,
        workspaceId: string,
        environmentId: string | null,
    ): Promise<void> => {
        const before = get()[choice][workspaceId] ?? null;
        const show = (id: string | null): void => {
            set((state) => ({ [choice]: changedActive(state[choice], workspaceId, id) }));
        };

        const save: Record<Choice, () => Promise<Result<unknown>>> = {
            activeEnvironmentIds: () =>
                bridge.environment.saveActive({ workspaceId, environmentId }),
            defaultEnvironmentIds: () =>
                bridge.environment.saveDefault({ workspaceId, environmentId }),
        };

        show(environmentId);

        const result = await save[choice]();

        // A code still to be told stays: the notice lets go of it, not a later success.
        if (result.ok) {
            return;
        }

        // Only what this one put on screen goes back: a later choice is not its to undo.
        if ((get()[choice][workspaceId] ?? null) === environmentId) {
            show(before);
        }

        set({ error: result.error.code });
    };

    const setActive = (workspaceId: string, environmentId: string | null): Promise<void> =>
        choose('activeEnvironmentIds', workspaceId, environmentId);

    /** Puts the choice of the window back, unless somebody made another one meanwhile. */
    const chooseBack = async (
        workspaceId: string,
        from: string | null,
        to: string | null,
    ): Promise<void> => {
        if ((get().activeEnvironmentIds[workspaceId] ?? null) === from) {
            await setActive(workspaceId, to);
        }
    };

    const update: EnvironmentLists['update'] = async (workspaceId, environmentId, changes) => {
        const { name } = changes;
        let listed = true;
        const read = async (): Promise<void> => {
            // A value written by hand takes the place of what a script set under its name.
            const [result] = await Promise.all([
                reload(workspaceId),
                get().readScriptVariables(workspaceId),
            ]);

            listed = result.ok;
        };

        const written = await writeAhead(ahead(read), [
            {
                change: rowPatched<Environment>(
                    workspaceId,
                    environmentId,
                    name === undefined ? {} : { name },
                    name,
                ),
                write: () => bridge.environment.update({ workspaceId, environmentId, changes }),
                written: () => {
                    set((state) => ({
                        secretWrites: secretWritesAfter(state, changes.variables),
                    }));
                },
            },
        ]);

        return written && listed;
    };

    const actions: EnvironmentListActions = {
        create: async (workspaceId, name, id = newId(), typedSince) => {
            const { activeEnvironmentIds, environments, readWorkspaceId } = get();
            const chosen = activeEnvironmentIds[workspaceId];
            // A choice naming an environment that is gone is no choice: the new one takes it.
            const takes =
                readWorkspaceId === workspaceId && !environments.some(({ id }) => id === chosen);
            const made = writeAhead(
                ahead(() => reload(workspaceId), typedSince),
                [
                    {
                        change: rowAdded(workspaceId, id, createEnvironment({ id, name })),
                        write: () => bridge.environment.create({ workspaceId, name, id }),
                    },
                ],
            );
            const choosing = takes ? setActive(workspaceId, id) : undefined;
            const taken = await made;

            await choosing;

            if (!taken && takes) {
                await chooseBack(workspaceId, id, chosen ?? null);
            }

            return taken ? id : null;
        },
        remove: async (workspaceId, environmentId) => {
            const chosen = get().activeEnvironmentIds[workspaceId] === environmentId;
            const removed = writeAhead(
                ahead(() => reload(workspaceId)),
                [
                    {
                        change: rowGone(workspaceId, environmentId),
                        write: () => bridge.environment.delete({ workspaceId, environmentId }),
                    },
                ],
            );
            const unchoosing = chosen ? setActive(workspaceId, null) : undefined;
            const taken = await removed;

            await unchoosing;

            if (taken) {
                // Main forgot what scripts set in it, and here it would come back with its id.
                await get().readScriptVariables(workspaceId);
            }

            if (!taken && chosen) {
                await chooseBack(workspaceId, null, environmentId);
            }

            return taken;
        },
        setActive,
        setDefault: (workspaceId, environmentId) =>
            choose('defaultEnvironmentIds', workspaceId, environmentId),
    };

    return { actions, update };
}
