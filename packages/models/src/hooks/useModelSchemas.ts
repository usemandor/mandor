import { fireAndForget } from '@mandor/shell';
import { useEffect, useMemo } from 'react';
import { useStore } from 'zustand';

import { loadModelSchemas } from '../lib/load-model-schemas.js';
import { modelsStore } from '../models-store.js';

const NONE: ReadonlyMap<string, string> = new Map();

/**
 * The schema of every model of a workspace, by name, as typed last: what a `$ref` by name calls.
 * Asked for the first time something needs them, and kept until the workspace is left.
 */
export function useModelSchemas(workspaceId: string | null): ReadonlyMap<string, string> {
    const asked = useStore(modelsStore, (state) => state.schemasOf === workspaceId);
    const schemas = useStore(modelsStore, (state) =>
        state.schemasOf === workspaceId ? state.schemas : null,
    );

    useEffect(() => {
        if (workspaceId !== null && !asked) {
            fireAndForget(loadModelSchemas(workspaceId));
        }
    }, [workspaceId, asked]);

    return useMemo(() => (schemas === null ? NONE : new Map(Object.entries(schemas))), [schemas]);
}
