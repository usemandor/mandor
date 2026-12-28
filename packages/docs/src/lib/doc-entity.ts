import type { ChangedEntity } from '@mandor/schema';

/** A doc as a change to the files of the repo names it: by its file, wherever it sits. */
export function docEntity(workspaceId: string, name: string): ChangedEntity {
    return { area: 'doc', workspaceId, name };
}
