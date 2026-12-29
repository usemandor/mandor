import type { ChangedEntity } from '@mandor/schema';

import type { ComponentKind } from './model-nodes.js';

/** A component as a change to the files of the repo names it: by its name, wherever it sits. */
export function componentEntity(
    kind: ComponentKind,
    workspaceId: string,
    name: string,
): ChangedEntity {
    return { area: kind, workspaceId, name };
}

export function modelEntity(workspaceId: string, name: string): ChangedEntity {
    return componentEntity('model', workspaceId, name);
}
