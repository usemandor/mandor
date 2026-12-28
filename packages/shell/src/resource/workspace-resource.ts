import {
    formatResourceUri,
    originSegment,
    parseResourceUri,
    type ResourceKind,
    type ResourceUri,
} from '@mandor/schema';

/** How the resources of one kind of file of a workspace are written and read back. */
export type WorkspaceResource = {
    of: (origin: string, workspaceId: string, path: string) => ResourceUri;
    /** The path back out of the URI; a resource of any other shape names none. */
    pathOf: (resource: ResourceUri) => string;
    /** The workspace of the resource, which is the one main is asked about. */
    workspaceOf: (resource: ResourceUri) => string;
};

/**
 * The path is the one of the URI and the workspace is a part of it, so a tab reads both off the
 * resource it was handed and never asks the window where it is.
 */
export function workspaceResource(kind: ResourceKind): WorkspaceResource {
    function partsOf(resource: ResourceUri): { path: string; workspace: string } | null {
        const parts = parseResourceUri(resource);

        return parts.scope === 'workspace' && parts.kind === kind ? parts : null;
    }

    return {
        of: (origin, workspaceId, path) =>
            formatResourceUri({
                scope: 'workspace',
                repo: originSegment(origin),
                workspace: workspaceId,
                kind,
                path,
            }),
        pathOf: (resource) => partsOf(resource)?.path ?? '',
        workspaceOf: (resource) => partsOf(resource)?.workspace ?? '',
    };
}
