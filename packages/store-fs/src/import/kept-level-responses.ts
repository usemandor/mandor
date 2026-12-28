import {
    answeredOnRequests,
    planRewritten,
    type ExistingResource,
    type ImportPlan,
    type ImportResource,
    type ResourcePlace,
} from '@mandor/interop-core';
import type { FolderSettings, ResponseExample } from '@mandor/schema';

import { readFolderSettings } from '../collection/read-folder-settings.js';
import { carriedBy, editedByHand } from './carried-settings.js';
import { ownFingerprint, ownFolderFingerprint, type OwnedSettings } from './own-collection.js';

/** The hash an import claims the settings of each kind of level with. */
const CLAIMS: Partial<Record<ResourcePlace, (level: OwnedSettings & { name: string }) => string>> =
    {
        collection: ownFingerprint,
        folder: ownFolderFingerprint,
    };

/**
 * Whether the level will stay as it is while the document says something else of it than it last
 * did. A document that says what it said takes nothing back from whoever edited the level.
 */
function staysBehind(
    file: FolderSettings,
    resource: ImportResource,
    claim: (level: OwnedSettings & { name: string }) => string,
): boolean {
    const brought = claim({ name: resource.name, ...carriedBy({ resource }) });

    return (
        editedByHand(file, resource.origin, claim(file)) &&
        file.importOrigin?.fingerprint !== brought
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
        const claim = CLAIMS[resource.place];

        if (claim === undefined) {
            continue;
        }

        const file = await readFolderSettings(root, workspaceId, resource.route);

        if (staysBehind(file, resource, claim)) {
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
