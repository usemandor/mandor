import type { ChangedEntity } from '@mandor/schema';

/** A connection as a change to the files of the repo names it. */
export function connectionEntity(workspaceId: string, connectionId: string): ChangedEntity {
    return { area: 'connection', workspaceId, id: connectionId };
}
