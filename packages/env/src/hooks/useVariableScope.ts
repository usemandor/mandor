import type { ScriptVariablePreview } from '@mandor/ipc';
import type { Environment } from '@mandor/schema';
import { useShellStore } from '@mandor/shell';
import type { VariableScope } from '@mandor/vars';
import { useContext, useMemo } from 'react';

import { ItemPlaceContext } from '../lib/item-place.js';
import { windowScope } from '../lib/window-scope.js';
import { useFolderChain } from './useFolderChain.js';
import { useStore } from 'zustand';

import { envStore } from '../env-store.js';

const NO_SCRIPT_VARIABLES: ScriptVariablePreview[] = [];

/**
 * What a field resolves against: the environment in force, the workspace, and — when the field
 * sits under an item — the chain of that item's folder — and what scripts set in that environment
 * of the workspace in front. It is the scope main will send with, so what is painted is what goes
 * out.
 */
export function useVariableScope(environment: Environment | undefined): VariableScope {
    const parentPath = useContext(ItemPlaceContext);
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);

    return useScopeAt(environment, workspaceId, parentPath);
}

/** The same scope for a place named by hand, outside the tree that knows where it stands. */
export function useScopeAt(
    environment: Environment | undefined,
    workspaceId: string | null,
    parentPath: string | null,
): VariableScope {
    // A place under no item never reads a chain.
    const chain = useFolderChain(parentPath === null ? null : workspaceId, parentPath);
    const globals = useStore(envStore, (state) => state.globals);
    const scriptVariables = useStore(
        envStore,
        (state) =>
            state.scriptVariables[workspaceId ?? '']?.[environment?.id ?? ''] ??
            NO_SCRIPT_VARIABLES,
    );

    return useMemo(
        () => windowScope(environment, globals, chain, scriptVariables),
        [environment, globals, chain, scriptVariables],
    );
}
