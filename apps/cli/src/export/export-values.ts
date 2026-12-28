import { workspaceWithValues, type WorkspaceData } from '@mandor/interop-core';
import { effectiveEnvironment, type Workspace } from '@mandor/schema';
import { valueWriter } from '@mandor/vars';

import type { ExportOptions } from './export-options.js';

export type ExportValues = {
    /** The data with each `{{name}}` as the export was asked to leave it. */
    written: (data: WorkspaceData) => WorkspaceData;
    /** The names that stayed as written for want of a value to write, once `written` ran. */
    unwritten: () => string[];
    /** The names that stayed as written since each send makes their value anew. */
    generated: () => string[];
};

const AS_KEPT: ExportValues = {
    written: (data) => data,
    unwritten: () => [],
    generated: () => [],
};

/**
 * What `--variables` says of the `{{name}}` of a workspace. `resolve` writes the values of the
 * environment `--env` names first, else of the default of the workspace. It is read from the
 * whole workspace, so a delivery that drops its environments is still written with their values.
 */
export function exportValues(
    data: WorkspaceData,
    { envs, variables }: Pick<ExportOptions, 'envs' | 'variables'>,
    workspace: Workspace,
): ExportValues {
    if (variables === 'keep') {
        return AS_KEPT;
    }

    const [named] = envs;
    const asked = data.environments.find(({ id, name }) => id === named || name === named);
    const serving = data.environments.filter(
        ({ id, name }) => envs.includes(id) || envs.includes(name),
    );
    const writer = valueWriter({
        environments: data.environments,
        environmentId:
            named === undefined ? effectiveEnvironment(null, workspace) : (asked?.id ?? null),
        globals: data.globals,
        serving: named === undefined ? undefined : serving.map(({ id }) => id),
    });

    return {
        written: (scoped) => workspaceWithValues(scoped, writer.at),
        unwritten: writer.unwritten,
        generated: writer.generated,
    };
}
