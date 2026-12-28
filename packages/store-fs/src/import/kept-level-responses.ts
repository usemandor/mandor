import {
    answeredOnRequests,
    partsApart,
    planRewritten,
    type ExistingResource,
    type ImportPlan,
    type ImportResource,
} from '@mandor/interop-core';
import type { FolderSettings, ResponseExample } from '@mandor/schema';

import { readFolderSettings } from '../collection/read-folder-settings.js';
import { carriedBy, claimBy, editedParts } from './carried-settings.js';
import { levelRuleOf, type LevelRule } from './level-write.js';

/**
 * Whether the level's responses will stay as they are while the document says something else of
 * them than it last did. A document that says what it said takes nothing back from whoever
 * edited them.
 */
function staysBehind(file: FolderSettings, resource: ImportResource, { hash }: LevelRule): boolean {
    const brought = hash({ name: resource.name, ...carriedBy({ resource }) });
    const claimed = claimBy(file, resource.origin) ?? '';

    return (
        editedParts(file, resource.origin, hash(file)).includes('responses') &&
        partsApart(claimed, brought).includes('responses')
    );
}

/**
 * The responses that stand at each level of the document the import will leave as a person has
 * it, by route. None for a workspace not there yet, nor when the import writes over edits.
 */
export async function keptLevelResponses(
    root: string,
    {
        workspaceId,
        overEdits,
    }: { workspaceId?: string | undefined; overEdits?: boolean | undefined },
    resources: readonly ImportResource[],
): Promise<ReadonlyMap<string, readonly ResponseExample[]>> {
    const kept = new Map<string, readonly ResponseExample[]>();

    if (workspaceId === undefined || overEdits === true) {
        return kept;
    }

    for (const resource of resources) {
        const rule = levelRuleOf(resource.place);

        if (rule === undefined) {
            continue;
        }

        const file = await readFolderSettings(root, workspaceId, resource.route);

        if (staysBehind(file, resource, rule)) {
            kept.set(resource.route, file.responses ?? []);
        }
    }

    return kept;
}

/**
 * The plan once each request takes as its own what a level left as a person has it will not say.
 * The levels are looked for where the plan settled them.
 */
export async function answeringKeptLevels(
    root: string,
    ask: Parameters<typeof keptLevelResponses>[1],
    plan: ImportPlan,
    existing: readonly ExistingResource[],
): Promise<ImportPlan> {
    const resources = plan.entries.flatMap(({ resource }) => resource ?? []);
    const kept = await keptLevelResponses(root, ask, resources);

    return planRewritten(plan, existing, (each) => answeredOnRequests(each, kept));
}
