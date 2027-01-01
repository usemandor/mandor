import type { SendableOf } from '@mandor/schema';

/**
 * What a contract is read for: the definition the request names, or else the server it points at
 * in the environment in force. Two requests of one place share what was read.
 */
export function grpcPlaceOf(
    request: SendableOf<'grpc'>,
    workspaceId: string,
    environmentId: string | null,
): string {
    const { authority, definition } = request.grpc;

    if (definition !== undefined) {
        return JSON.stringify([workspaceId, definition]);
    }

    return JSON.stringify([workspaceId, null, environmentId, request.url, authority ?? null]);
}
