import { workspaceWithValues, type WorkspaceData } from '@mandor/interop-core';
import { rulingEnvironmentId } from '@mandor/runner';
import { valueWriter } from '@mandor/vars';

import { storedChoices } from '../environment/active-environment.handlers.js';

/** Where the values come from: the whole workspace as it was read, and where it lives. */
export type ValuesPlace = { root: string; workspaceId: string; data: WorkspaceData };

/**
 * `cut` with the value of each `{{name}}`, of the environment that rules the window on this
 * workspace. The values come from the whole read, so an export that leaves its environments out
 * is still written with them. What is marked secret is never written: its value is not read.
 */
export async function valuesWritten(
    { root, workspaceId, data }: ValuesPlace,
    cut: WorkspaceData,
): Promise<WorkspaceData> {
    const chosen = (await storedChoices(root))[workspaceId] ?? null;
    const environmentId = await rulingEnvironmentId(root, workspaceId, chosen);
    const { environments, globals } = data;
    const writer = valueWriter({ environments, environmentId, globals });

    return workspaceWithValues(cut, writer.at);
}
