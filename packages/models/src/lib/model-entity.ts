import type { ChangedEntity } from '@mandor/schema';

/** A model as a change to the files of the repo names it: by its name, wherever it sits. */
export function modelEntity(workspaceId: string, name: string): ChangedEntity {
    return { area: 'model', workspaceId, name };
}
