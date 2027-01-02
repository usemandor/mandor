import type { Connection } from '@mandor/schema';

/**
 * What the contract of a connection is read for: its definition, or the server it dials with the
 * environment that fills the address.
 */
export function connectionGrpcPlace(
    workspaceId: string,
    connection: Connection | undefined,
    environmentId: string | null,
): string {
    const definition = connection?.grpc?.definition;

    if (definition !== undefined) {
        return JSON.stringify([workspaceId, definition]);
    }

    return JSON.stringify([workspaceId, null, connection?.id, connection?.url, environmentId]);
}
