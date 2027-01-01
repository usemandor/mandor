import {
    formatResourceUri,
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    parseResourceUri,
    REQUEST_ITEM_KIND,
    originSegment,
    type ResourceUri,
    type SendableKind,
} from '@mandor/schema';

/** The kind of the tab of a request saved nowhere yet. */
export const LOOSE_REQUEST_TAB_KIND = 'loose-request';

/** The word of each kind of request: its line in a menu, and what a new one is called. */
export const REQUEST_KIND_WORD: Record<
    SendableKind,
    'graphqlRequest' | 'grpcRequest' | 'httpRequest'
> = {
    [GRAPHQL_REQUEST_ITEM_KIND]: 'graphqlRequest',
    [GRPC_REQUEST_ITEM_KIND]: 'grpcRequest',
    [REQUEST_ITEM_KIND]: 'httpRequest',
};

/**
 * A request of the workspace that belongs to no collection: it lives in the window until the
 * person says where it goes, so its path is an id nobody chose and no file answers to it.
 */
export function looseResource(origin: string, workspaceId: string, id: string): ResourceUri {
    return formatResourceUri({
        scope: 'workspace',
        repo: originSegment(origin),
        workspace: workspaceId,
        kind: 'loose',
        path: id,
    });
}

/** The id and the workspace of a request saved nowhere, or nothing for any other resource. */
export function loosePartsOf(resource: ResourceUri): { id: string; workspaceId: string } | null {
    const parts = parseResourceUri(resource);

    if (parts.scope !== 'workspace' || parts.kind !== 'loose') {
        return null;
    }

    return { id: parts.path, workspaceId: parts.workspace };
}

/** The tab of a request saved nowhere: one per request, named after it. */
export function looseTabId(id: string): string {
    return `${LOOSE_REQUEST_TAB_KIND}-${id}`;
}
