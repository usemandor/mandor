import type { InteropScope } from '../scope/interop-scope.js';
import type { WorkspaceData } from './workspace-data.js';

/** What of the workspace a format may take along with a collection, by the kind it has in the outline. */
export type BesideKind = 'connection' | 'doc' | 'environment';

/** The description of the one collection a collection export is opened on; none of several. */
function descriptionOfOne(collections: WorkspaceData['collections']): { description?: string } {
    const description = collections.length === 1 ? collections[0]?.settings.description : undefined;

    return description === undefined || description === '' ? {} : { description };
}

/**
 * What of the workspace a scope reaches: a collection reaches its collections and nothing above,
 * save what the format takes beside them. The one collection a door was opened on gives its name
 * to the document, which is what the person came to take out.
 */
const CUT_BY_SCOPE: Readonly<
    Record<InteropScope, (data: WorkspaceData, beside: readonly BesideKind[]) => WorkspaceData>
> = {
    collection: (
        {
            name,
            collections,
            connections,
            docs,
            models,
            responses,
            environments,
            defaultEnvironment,
        },
        beside,
    ) => ({
        name: collections.length === 1 ? (collections[0]?.name ?? name) : name,
        ...(defaultEnvironment === undefined ? {} : { defaultEnvironment }),
        ...descriptionOfOne(collections),
        ...(beside.includes('connection')
            ? { connections, connectionEnvironments: environments }
            : { connections: [] }),
        environments: beside.includes('environment') ? environments : [],
        globals: [],
        docs: beside.includes('doc') ? docs : [],
        ...(models === undefined ? {} : { models }),
        ...(responses === undefined ? {} : { responses }),
        collections,
    }),
    workspace: (data) => data,
};

/**
 * The workspace cut to what the scope covers, before the outline is drawn or the leaves are
 * chosen: a collection export offers of the workspace what the format takes beside a collection
 * (its `beside`), and nothing else of it.
 */
export function workspaceDataInScope(
    data: WorkspaceData,
    scope: InteropScope,
    beside: readonly BesideKind[] = [],
): WorkspaceData {
    return CUT_BY_SCOPE[scope](data, beside);
}
