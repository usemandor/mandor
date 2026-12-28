import {
    importPlan,
    leaveOutUnstored,
    resourcesInScope,
    type Degradation,
    type FolderSetting,
    type InteropFormat,
    type InteropScope,
    type StorableKind,
    type WorkspaceData,
} from '@mandor/interop-core';
import type { WorkspaceKind } from '@mandor/schema';

import { workspaceOfPlan } from './stored-workspace.js';

/**
 * What each app keeps of an import, as its `main/formats.ts` says: the kinds of leaf it stores
 * and the settings its folders have. Copied here because a test of this package does not reach
 * the apps; the e2e of each app is where the two meet.
 */
const KEEPS: Record<
    WorkspaceKind,
    { stores: readonly StorableKind[]; folderSettings: readonly FolderSetting[] }
> = {
    sync: {
        stores: ['request'],
        folderSettings: ['description', 'variables', 'auth', 'headers', 'responses'],
    },
    async: { stores: ['message', 'connection'], folderSettings: ['description', 'variables'] },
};

/**
 * What a format covers when the app opens its door: the workspace when it can carry it whole, the
 * collection otherwise, which is the only door a specification has.
 */
export function scopeOf(format: InteropFormat): InteropScope {
    return format.scopes.includes('workspace') ? 'workspace' : 'collection';
}

/** The ids an import mints for what is new: any, as long as each is its own. */
function counter(): () => string {
    let next = 0;

    return () => {
        next += 1;

        return `minted-${String(next)}`;
    };
}

/** What an import reads back: the workspace that leaves, and every loss the import said on the way. */
type ReadBack = { data: WorkspaceData; degradations: Degradation[] };

/**
 * What was written with a format, read back the way an import reads it: text out, the codec's
 * read in the scope the format is opened at, the plan against an empty workspace, what the app
 * keeps, and the workspace that leaves. No disk in between.
 */
export async function readBackWithLosses(
    format: InteropFormat,
    app: WorkspaceKind,
    data: WorkspaceData,
): Promise<ReadBack> {
    const codec = await format.load();
    const files = codec
        .documentsOf(data)
        .map(({ path, document }) => ({ path, text: codec.textOf(document) }));

    return importedWith(format, app, files);
}

/** The workspace an import makes of some files, against an empty one. */
export async function importedWith(
    format: InteropFormat,
    app: WorkspaceKind,
    files: Parameters<Awaited<ReturnType<InteropFormat['load']>>['read']>[0],
): Promise<ReadBack> {
    const codec = await format.load();
    const scope = scopeOf(format);
    const read = await codec.read(files, scope);
    const { stores, folderSettings } = KEEPS[app];
    const plan = importPlan(resourcesInScope(read.resources, scope), [], counter());
    const left = leaveOutUnstored(plan, stores, folderSettings);

    return {
        data: workspaceOfPlan(read.name, left),
        degradations: left.entries.flatMap(({ resource }) => resource?.degradations ?? []),
    };
}

/** The workspace an import reads back, with no word of what it lost. */
export async function readBack(
    format: InteropFormat,
    app: WorkspaceKind,
    data: WorkspaceData,
): Promise<WorkspaceData> {
    return (await readBackWithLosses(format, app, data)).data;
}
