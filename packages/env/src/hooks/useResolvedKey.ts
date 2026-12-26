import type { Environment } from '@mandor/schema';
import { resolveText } from '@mandor/vars';
import { useStore } from 'zustand';

import { envStore } from '../env-store.js';
import { useScopeAt } from './useVariableScope.js';

/**
 * A key for what a template says once its variables are resolved at a place, so that what hangs
 * from it is read again when a variable changes value. A secret never enters it: its name stays,
 * followed by how many times a secret was written from this window.
 */
export function useResolvedKey(
    environment: Environment | undefined,
    workspaceId: string | null,
    parentPath: string | null,
    template: string,
): string {
    const scope = useScopeAt(environment, workspaceId, parentPath);
    const secretWrites = useStore(envStore, (state) => state.secretWrites);
    const resolved = resolveText(template, scope, { secrets: 'off' });

    return resolved.withheld === undefined
        ? resolved.text
        : `${resolved.text}#${String(secretWrites)}`;
}
