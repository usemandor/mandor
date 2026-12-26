import { formatResourceUri, originSegment, type ResourceUri } from '@mandor/schema';

export function environmentResource(
    origin: string,
    workspaceId: string,
    environmentId: string,
): ResourceUri {
    return formatResourceUri({
        scope: 'workspace',
        repo: originSegment(origin),
        workspace: workspaceId,
        kind: 'environment',
        path: environmentId,
    });
}
