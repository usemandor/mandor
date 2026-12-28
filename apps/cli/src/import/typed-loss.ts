import type { ImportPlan, ImportPlanEntry, ResourcePlace } from '@mandor/interop-core';
import type { Variable } from '@mandor/schema';
import { readEnvironment, readGlobals } from '@mandor/store-fs';

import { assertNoTypedSecret } from '../mcp/variable-change.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';

type VariablesOf = (
    root: string,
    workspaceId: string,
    entry: ImportPlanEntry,
) => Promise<readonly Variable[]>;

/** What the file an entry writes over holds: only an update finds an environment there. */
const REWRITTEN: Partial<Record<ResourcePlace, VariablesOf>> = {
    environment: async (root, workspaceId, entry) => {
        if (entry.class !== 'update') {
            return [];
        }

        return (await readEnvironment(root, workspaceId, entry.route)).variables;
    },
    globals: async (root) => (await readGlobals(root)).variables,
};

/** Before anything is written: the import would blank a value that only the file holds. */
export async function assertNothingTypedIsLost(
    { repo, workspace }: FoundWorkspace,
    plan: ImportPlan,
): Promise<void> {
    const written = plan.entries.filter((entry) => entry.selected && entry.unchanged !== true);
    const held = await Promise.all(
        written.map(
            async (entry) => (await REWRITTEN[entry.place]?.(repo.root, workspace.id, entry)) ?? [],
        ),
    );

    assertNoTypedSecret(held.flat());
}
