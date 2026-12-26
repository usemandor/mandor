import { rulingEnvironmentId } from '@mandor/env';
import type { Connection } from '@mandor/schema';

/**
 * The environment a connection resolves against: the one it pinned, and with none of its own the
 * one of the window, as Request does; past that, the default of the workspace.
 */
export function connectionEnvironmentId(
    state: Parameters<typeof rulingEnvironmentId>[0],
    workspaceId: string,
    connection: Pick<Connection, 'environmentId'>,
): string | null {
    return rulingEnvironmentId(state, workspaceId, connection.environmentId ?? undefined);
}
